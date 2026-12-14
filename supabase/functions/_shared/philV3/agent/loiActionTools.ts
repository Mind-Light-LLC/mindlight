/**
 * Phil LOI in-turn ACTION tools (Edge / Deno runtime).
 *
 * The first product vertical riding the A3 action substrate (`actionTools.ts`). Builds
 * the two governed LOI `AgentActionTool`s:
 *   - create-application-folder: stages a `commits_on_approve` folder action verbatim
 *     from the model args (no composition needed).
 *   - generate-loi-docx: loads the bounded source pack via the injected
 *     `LoiComposePort`, composes the grounded LOI sections (grounded About / The Need /
 *     Our Programs from the mission ledger + programs + the website RAG corpus,
 *     Alignment from funder priorities, honest bracketed placeholders for the ask
 *     amount / specific outcome / beneficiary count), then stages a `commits_on_approve`
 *     action carrying the composed sections + the placeholder list in `args` and the
 *     surviving citations in `groundingRefs`.
 *
 * STAGE, NEVER EXECUTE. Each tool's `stage()` builds a `TaskActionV1` and returns it;
 * it never invokes a capability handler, never writes a nonprofit row, and never
 * assembles `.docx` bytes (that is the browser's job at the approval boundary). The
 * `target` is the LOI capability name (kebab-case), which the LAM `WRITE_ACTIONS`
 * allowlist holds, so the staged action resolves to `commits_on_approve` risk.
 *
 * Bounded failure: a blank `opportunity_id`, or a `loadSourcePack` that throws, yields
 * `{ ok: false, action: null }` with a bounded payload (no raw error string leaked), so
 * the loop accumulates no action. Mirrors the read-tool bounded-failure posture.
 *
 * NOT MOUNTED, and deliberately so since 2026-08-17 (launch task T018). Nothing in
 * production calls `createLoiActionTools`: there is no `LoiComposePort` implementation
 * outside the test fakes, neither capability is in `CAPABILITY_CATALOG` or
 * `PHIL_ACTION_CAPABILITY_NAMES`, and the client has no handler for either target. The
 * reasons and the question to answer before mounting are in
 * `docs/product/LAUNCH_READINESS_CHECKLIST.md`; the absence itself is asserted in
 * the LOI vertical-deferred test suite.
 *
 * Consumes the spine ONLY via sibling agent + skill modules + the registry/LAM types.
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability } from '../../world-model/registry/types.ts';
import { buildStagedTaskAction } from './actionTools.ts';
import type { AgentActionTool, ActionToolResult, ReadToolContext } from './types.ts';
import {
  composeLoiSections,
  type LoiComposePort,
  type LoiSourcePack,
} from '../skills/loiCompose.io.ts';
import { LOI_WRITE_CAPABILITIES } from '../../world-model/registry/loiCapabilities.ts';

const FOLDER_CAPABILITY = 'create-application-folder';
const LOI_CAPABILITY = 'generate-loi-docx';

/** Read a required non-empty string arg; null when missing or blank. */
function readRequiredString(args: Record<string, unknown>, key: string): string | null {
  const v = args[key];
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Read an optional string arg; null when missing or blank. */
function readOptionalString(args: Record<string, unknown>, key: string): string | null {
  const v = args[key];
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Map a catalog `Capability` into the `ProviderTool` shape the model sees. */
function toolFromCapability(cap: Capability): AgentActionTool['tool'] {
  return {
    name: cap.name,
    description: cap.description,
    inputSchema: cap.input as unknown as Record<string, unknown>,
  };
}

/** Look up a declared LOI capability by name (defensive; the set is frozen). */
function loiCapability(name: string): Capability {
  const found = LOI_WRITE_CAPABILITIES.find((c) => c.name === name);
  if (!found) {
    // The LOI capability set is a frozen constant; a miss is a programming error, not a
    // runtime condition. Throwing here would surface it at construction (test) time.
    throw new Error(`LOI capability not declared: ${name}`);
  }
  return found;
}

/** A bounded staging failure result (no action accumulated, no raw error leaked). */
function stagingFailure(summary: string): ActionToolResult {
  return { ok: false, action: null, payload: { staged: false, summary } };
}

/**
 * The folder action tool: stages a `commits_on_approve` folder `TaskActionV1` verbatim
 * from the model args. No composition. Refuses a blank `opportunity_id`.
 */
function buildFolderTool(): AgentActionTool {
  const cap = loiCapability(FOLDER_CAPABILITY);
  return {
    tool: toolFromCapability(cap),
    capabilityName: FOLDER_CAPABILITY,
    risk: 'commits_on_approve',
    stage: (args: Record<string, unknown>, _ctx: ReadToolContext) => {
      const opportunityId = readRequiredString(args, 'opportunity_id');
      if (!opportunityId) {
        return Promise.resolve(
          stagingFailure('I need the grant opportunity before I can stage an application folder.'),
        );
      }
      const folderLabel = readOptionalString(args, 'folder_label');
      const action = buildStagedTaskAction(FOLDER_CAPABILITY, {
        opportunity_id: opportunityId,
        folder_label: folderLabel,
      });
      return Promise.resolve({
        ok: true,
        action,
        payload: {
          staged: true,
          target: FOLDER_CAPABILITY,
          summary: 'Staged an application folder for your approval.',
        },
      });
    },
  };
}

/**
 * The generate-LOI action tool: loads the source pack, composes the grounded sections,
 * and stages a `commits_on_approve` LOI `TaskActionV1` carrying the composed sections +
 * placeholders in `args` and the surviving citations in `groundingRefs`. Never writes,
 * never assembles `.docx` bytes. Bounded failure on a blank id or a throwing port.
 */
function buildLoiTool(port: LoiComposePort): AgentActionTool {
  const cap = loiCapability(LOI_CAPABILITY);
  return {
    tool: toolFromCapability(cap),
    capabilityName: LOI_CAPABILITY,
    risk: 'commits_on_approve',
    stage: async (
      args: Record<string, unknown>,
      ctx: ReadToolContext,
    ): Promise<ActionToolResult> => {
      const opportunityId = readRequiredString(args, 'opportunity_id');
      if (!opportunityId) {
        return stagingFailure('I need the grant opportunity before I can compose the LOI.');
      }
      const applicationId = readOptionalString(args, 'application_id');
      const nonprofitId = ctx.capabilityContext.nonprofitId;
      if (!nonprofitId) {
        return stagingFailure('I need your workspace context before I can compose the LOI.');
      }

      let pack: LoiSourcePack;
      try {
        pack = await port.loadSourcePack(nonprofitId, opportunityId);
      } catch {
        // Never leak the raw DB / loader error string.
        return stagingFailure('I could not load your data to compose the LOI just now.');
      }

      const composition = composeLoiSections(pack);
      const action = buildStagedTaskAction(LOI_CAPABILITY, {
        opportunity_id: opportunityId,
        application_id: applicationId,
        sections: composition.sections,
        placeholders: composition.placeholders,
      });
      // Attach only the citations that survived grounding; placeholders carry no ref.
      action.groundingRefs = {
        about: composition.groundingRefs.about,
        theNeed: composition.groundingRefs.theNeed,
        ourPrograms: composition.groundingRefs.ourPrograms,
        alignment: composition.groundingRefs.alignment,
      };
      return {
        ok: true,
        action,
        payload: {
          staged: true,
          target: LOI_CAPABILITY,
          summary: 'Staged a grounded Letter of Intent for your approval.',
          placeholderCount: composition.placeholders.length,
        },
      };
    },
  };
}

/**
 * Build the LOI in-turn ACTION-tool set: the folder tool + the generate-LOI tool (the
 * latter closing over the injected `LoiComposePort`). Both STAGE a `commits_on_approve`
 * `TaskActionV1` and never execute a write. The caller offers this bounded set to the
 * aware loop for the LOI vertical; the model is never handed the whole write surface.
 */
export function createLoiActionTools(port: LoiComposePort): AgentActionTool[] {
  return [buildFolderTool(), buildLoiTool(port)];
}
