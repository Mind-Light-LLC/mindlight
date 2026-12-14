/**
 * commits_on_approve specialists as STAGED in-turn tools (rewire slice 3,
 * increment 4).
 *
 * A commits_on_approve skill (mission_seed, mission_edit) never applies its
 * change at draft time: its run() builds a proposal and puts the governed
 * commit payload on `draft.draftAction`; the envelope carries it to the
 * approve UI, and the human-approved commit executes through the existing
 * server-enforced commit endpoints. This wrapper gives the aware assist loop
 * the SAME power with the SAME governance: the tool runs the specialist's
 * run() (NEVER its commit()), feeds the proposal text back to the model, and
 * captures the draftAction into a per-turn collector the assist skill folds
 * onto its own envelope. Nothing is written server-side at stage time, exactly
 * like the routed path.
 *
 * ONE STAGED PROPOSAL PER TURN: the envelope has a single `draftAction` slot,
 * so the collector is first-wins; a second staging attempt in the same turn is
 * refused with a bounded payload the model can read and relay.
 *
 * FLAG: `PHIL_STAGED_SPECIALIST_TOOLS_ENABLED`, DEFAULT ON; explicit `0` /
 * `false` disables (surgical kill switch, independent of the read-only
 * specialist tools flag). FAIL-SOFT: a specialist failure or abstain returns a
 * bounded payload, never throws. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import type { Skill, SkillRunArgs } from '../skills/types.ts';
import type { AgentReadTool, ReadToolResult, RetrievedSource } from './types.ts';
import { FINANCE_STAGED_SPECIALIST_TOOL_SPECS } from './financeSpecialistSpecs.ts';

/** The staged-specialist kill switch (DEFAULT ON; explicit off disables). */
export const PHIL_STAGED_SPECIALIST_TOOLS_FLAG = 'PHIL_STAGED_SPECIALIST_TOOLS_ENABLED' as const;
// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_STAGED_SPECIALIST_TOOLS_FLAG = PHIL_STAGED_SPECIALIST_TOOLS_FLAG;

type EnvGetter = (key: string) => string | undefined;

/** Whether staged specialist tools are offered to the aware loop (DEFAULT ON). */
export function areStagedSpecialistToolsEnabled(env: EnvGetter = Deno.env.get): boolean {
  // WAVE4-COMPAT: remove PHIL_V3_STAGED_SPECIALIST_TOOLS_ENABLED fallback in W4-C1
  const raw = (
    env(PHIL_STAGED_SPECIALIST_TOOLS_FLAG) ?? env('PHIL_V3_STAGED_SPECIALIST_TOOLS_ENABLED')
  )
    ?.trim()
    .toLowerCase();
  return raw !== '0' && raw !== 'false';
}

/** Bounded proposal text fed back to the model. */
const PROPOSAL_TEXT_MAX = 4000;
/** Bounded snippet per retrieval-set source. */
const SOURCE_SNIPPET_MAX = 280;
/** Bounded model-supplied request text handed to the specialist. */
const REQUEST_MAX = 2000;

function bounded(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** One staged proposal captured from a specialist run this turn. */
export interface StagedSpecialistDraft {
  specialist: string;
  draftAction: Record<string, unknown>;
  proposalText: string;
}

/**
 * The per-turn collector the assist skill creates before the loop and reads
 * after it. First-wins by contract (one envelope draftAction slot); `stage`
 * returns false when the slot is already occupied so the tool can tell the
 * model instead of silently overwriting a proposal the user is about to see.
 */
export interface StagedDraftCollector {
  readonly staged: StagedSpecialistDraft | null;
  stage(draft: StagedSpecialistDraft): boolean;
}

export function createStagedDraftCollector(): StagedDraftCollector {
  let staged: StagedSpecialistDraft | null = null;
  return {
    get staged(): StagedSpecialistDraft | null {
      return staged;
    },
    stage(draft: StagedSpecialistDraft): boolean {
      if (staged !== null) return false;
      staged = draft;
      return true;
    },
  };
}

interface StagedSpecialistToolSpec {
  toolName: string;
  description: string;
}

/**
 * The increment-4 allowlist: the Mission Ledger pair (plus financeSpecialistSpecs.ts). grant_submit and
 * grant_outcome stay routed-only until their blast radius earns a wrap. Every
 * description carries the staged-not-applied contract because the tool result
 * is the only place the model learns it.
 */
export const STAGED_SPECIALIST_TOOL_SPECS: Readonly<Record<string, StagedSpecialistToolSpec>> = {
  mission_seed: {
    toolName: 'stage_mission_seed',
    description:
      'STAGE the first Mission Ledger for this organization (mission, pillars, ' +
      'aspirations) as a proposal the user must approve; it applies NOTHING now. ' +
      'Use when the user asks to seed or set up their mission ledger and none ' +
      'exists. Pass everything they said about mission/pillars in `request`. ' +
      'After it stages, tell the user the proposal awaits their approval; NEVER ' +
      'say it was created or saved.',
  },
  mission_edit: {
    toolName: 'stage_mission_edit',
    description:
      'STAGE an edit to the existing Mission Ledger (mission wording, pillars, ' +
      'aspirations) as a proposal the user must approve; it applies NOTHING now. ' +
      'Use when the user asks to change ledger content. Pass the exact change in ' +
      '`request`. After it stages, tell the user the proposal awaits their ' +
      'approval; NEVER say it was updated or saved.',
  },
  ...FINANCE_STAGED_SPECIALIST_TOOL_SPECS,
};

function specToolSchema(spec: StagedSpecialistToolSpec): ProviderTool {
  return {
    name: spec.toolName,
    description: spec.description,
    inputSchema: {
      type: 'object',
      properties: {
        request: {
          type: 'string',
          description:
            'The proposal for the specialist, in plain language, carrying every ' +
            'detail from the conversation (wording, pillars, goals).',
        },
      },
      required: ['request'],
    },
  };
}

function readRequest(args: Record<string, unknown>, fallback: string): string {
  const value = args.request;
  if (typeof value !== 'string' || value.trim().length === 0) return bounded(fallback, REQUEST_MAX);
  return bounded(value, REQUEST_MAX);
}

function draftSources(
  skillName: string,
  text: string,
  citations: readonly RetrievedSource['citation'][],
): RetrievedSource[] {
  const snippet = bounded(text, SOURCE_SNIPPET_MAX);
  const out: RetrievedSource[] = [];
  for (const citation of citations) {
    if (citation) out.push({ label: skillName, snippet, citation });
  }
  return out;
}

/** Wrap ONE allowlisted commits_on_approve specialist as a staging tool. */
export function createStagedSpecialistTool(
  skill: Skill,
  base: SkillRunArgs,
  collector: StagedDraftCollector,
): AgentReadTool | null {
  const spec = STAGED_SPECIALIST_TOOL_SPECS[skill.contract.name];
  if (!spec) return null;
  return {
    tool: specToolSchema(spec),
    capabilityName: `specialist.staged.${skill.contract.name}`,
    async run(args: Record<string, unknown>): Promise<ReadToolResult> {
      const request = readRequest(args, base.message.text);
      try {
        const draft = await skill.run({
          message: { ...base.message, text: request },
          session: base.session,
          provider: base.provider,
          ctx: base.ctx,
        });
        if (draft.abstained) {
          return {
            ok: false,
            payload: { specialist: skill.contract.name, abstained: draft.abstained.reason },
            retrieved: [],
          };
        }
        const draftAction = draft.draftAction ?? null;
        if (!draftAction) {
          return {
            ok: false,
            payload: { specialist: skill.contract.name, error: 'nothing_staged' },
            retrieved: [],
          };
        }
        const proposalText = bounded(draft.text, PROPOSAL_TEXT_MAX);
        const accepted = collector.stage({
          specialist: skill.contract.name,
          draftAction,
          proposalText,
        });
        if (!accepted) {
          return {
            ok: false,
            payload: {
              specialist: skill.contract.name,
              error:
                'a proposal is already staged this turn; ask the user to approve or discard it first',
            },
            retrieved: [],
          };
        }
        return {
          ok: true,
          payload: {
            specialist: skill.contract.name,
            staged: true,
            awaiting: 'user approval',
            proposal: proposalText,
          },
          retrieved: draftSources(skill.contract.name, draft.text, draft.citations),
        };
      } catch {
        return {
          ok: false,
          payload: { specialist: skill.contract.name, error: 'specialist_failed' },
          retrieved: [],
        };
      }
    },
  };
}

/**
 * Build the staged specialist tool set for one assist turn (flag-gated, with
 * visibility scoped by `recordAccess` rather than regex intent filtering).
 */
export function createStagedSpecialistTools(
  skills: readonly Skill[],
  base: SkillRunArgs,
  collector: StagedDraftCollector,
  env: EnvGetter = Deno.env.get,
): AgentReadTool[] {
  if (!areStagedSpecialistToolsEnabled(env)) return [];
  const out: AgentReadTool[] = [];
  for (const skill of skills) {
    const wrapped = createStagedSpecialistTool(skill, base, collector);
    if (wrapped) out.push(wrapped);
  }
  return out;
}
