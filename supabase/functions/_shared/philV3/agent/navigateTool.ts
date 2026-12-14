/**
 * Phil in-turn NAVIGATE tool (Edge / Deno runtime). Spatial program Rung 4.
 *
 * The read-only sibling of `actionTools.ts`: `createNavigateUserTool` returns ONE
 * `AgentActionTool` the aware loop may call to STAGE a dashboard navigation for
 * the user. STAGE, NEVER EXECUTE: `stage()` is PURE - it validates the requested
 * target and returns a `TaskActionV1` (`actionKind: 'navigate'`, risk
 * `read_only`); it touches no DB and moves no window itself. The staged action
 * rides `AwareTurnResult.stagedActions` into the envelope's
 * `artifacts.taskActions`, where the EXISTING client rail executes it: the
 * approval card by click, or `usePhilLamAutoExecute` -> `runTaskActionsLive` ->
 * `dispatchDashboardTabNavigation` automatically when the client auto-safe
 * flags are on (navigate is `isAutoSafeTaskAction` by construction). The client
 * executor re-validates the target against its own catalog and the workspace's
 * `allowedTabs`, so a stale or forged target can never move anyone anywhere.
 *
 * Targets are the INTERSECTION of the workspace atlas (visible windows only)
 * and the LAM navigate mode keys (the closed navigable set), so the tool can
 * only stage motion toward a window that is both on the user's screen chrome
 * and allowed by the navigate catalog - and the model is handed that exact
 * list in the tool schema, ending the guess-then-silently-drop failure mode.
 *
 * The tool description carries the NARRATION CONTRACT: announce the
 * destination and what the user will find there (the atlas line), and stage at
 * most one navigation per turn. Pure constants + pure factory; no I/O, no env
 * reads (the offering flag lives at the runner port's env seam). No `any`. No
 * em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import { getSurface, listNavigableSurfaces } from '../../platform/surfaceRegistry.ts';
import type { AgentActionTool } from './types.ts';

/** The tool name the model sees (also the staged action's capability label). */
export const NAVIGATE_USER_TOOL_NAME = 'navigate_user' as const;

/**
 * Stageable navigation targets: every surface the registry marks visible AND
 * navigable, which since Track A5 includes `<tab>:<subTab>` addresses. Computed
 * once; registry order, stable for the tool schema and the self-correction hint.
 *
 * This used to be the INTERSECTION of the workspace atlas and a hand-mirrored
 * mode-key list, which is how the Giving Map ended up unreachable: it was in
 * the catalog and missing from the atlas, so the intersection dropped it.
 */
export const NAVIGATE_USER_TARGETS: readonly string[] = listNavigableSurfaces().map(
  (entry) => entry.id,
);

/** Human label for a target: "Grants", or "Settings, Giving" for a section. */
function destinationLabel(target: string): string {
  const entry = getSurface(target);
  if (!entry) return target;
  if (entry.subTab === null) return entry.label;
  const parent = getSurface(entry.tab);
  return parent ? `${parent.label}, ${entry.label}` : entry.label;
}

/**
 * The default intent line. Top-level targets keep the long-standing
 * "Open the X window" phrasing; a section reads as "Open Settings, Giving",
 * because "the Settings, Giving window" is not a thing a user would recognize.
 */
function destinationIntent(target: string): string {
  const entry = getSurface(target);
  if (entry && entry.subTab === null) return `Open the ${entry.label} window`;
  return `Open ${destinationLabel(target)}`;
}

/** One-line destination summary for the narration contract. */
function destinationLine(target: string): string {
  const entry = getSurface(target);
  return entry ? `${destinationLabel(target)}: ${entry.line}` : target;
}

/**
 * Build the single navigate-user ACTION tool. `stage()` never throws: an
 * unknown or non-navigable target returns `ok: false` with the allowed list so
 * the model self-corrects in-turn instead of silently losing the action.
 */
export function createNavigateUserTool(): AgentActionTool {
  const targetList = NAVIGATE_USER_TARGETS.join(', ');
  return {
    capabilityName: NAVIGATE_USER_TOOL_NAME,
    risk: 'read_only',
    tool: {
      name: NAVIGATE_USER_TOOL_NAME,
      description:
        'Stage opening a dashboard window for the user (they approve or it runs as a safe ' +
        'auto step; you never move them yourself). Use it when the user asks to go ' +
        'somewhere, to be shown something, or when your answer ends at a specific window. ' +
        `Allowed targets: ${targetList}. A target with a colon is a section inside a window ` +
        '(`settings:giving` is the Giving section of Settings): prefer the most specific one ' +
        'that answers the question. Stage AT MOST ONE navigation per turn, and in your ' +
        'answer tell the user where you are taking them and what they will find there, ' +
        'using the workspace guide.',
      inputSchema: {
        type: 'object',
        properties: {
          target: {
            type: 'string',
            enum: [...NAVIGATE_USER_TARGETS],
            description:
              'The dashboard window or section to open (a mode key, or `<tab>:<section>`).',
          },
          reason: {
            type: 'string',
            description: 'One short clause on why, shown to the user with the action.',
          },
        },
        required: ['target'],
        additionalProperties: false,
      },
    },
    stage: (args) => {
      const raw = typeof args.target === 'string' ? args.target.trim().toLowerCase() : '';
      const reason = typeof args.reason === 'string' ? args.reason.trim().slice(0, 140) : '';
      if (!raw || !NAVIGATE_USER_TARGETS.includes(raw)) {
        return Promise.resolve({
          ok: false,
          action: null,
          payload: {
            error: `"${raw || '(empty)'}" is not a navigable window or section.`,
            allowedTargets: [...NAVIGATE_USER_TARGETS],
          },
        });
      }
      const label = destinationLabel(raw);
      const action: TaskActionV1 = {
        taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
        stepIndex: 0,
        intent: reason.length > 0 ? reason : destinationIntent(raw),
        actionKind: 'navigate',
        target: raw,
        args: { label: `Open ${label}` },
        risk: 'read_only',
      };
      return Promise.resolve({
        ok: true,
        action,
        payload: {
          staged: true,
          target: raw,
          summary:
            `Staged navigation to ${label}. In your answer, tell the user ` +
            `you are taking them there and what they will find. ${destinationLine(raw)}`,
        },
      });
    },
  };
}
