/**
 * Phil in-turn OPEN RECORD tool (Edge / Deno runtime).
 *
 * `navigateTool.ts` stages motion toward a WINDOW, from a closed enum of
 * surfaces. This is its sibling for the other half of the address space: a
 * specific RECORD inside a window. "Open the Hewlett application" is not
 * reachable through the navigate catalog, because a record id can never be an
 * enum member, and until this tool existed Phil could name a grant it had just
 * read and had no way to put it on the user's screen.
 *
 * TWO ENTITY KINDS, and only two, because only two record addresses provably
 * exist in the client today:
 *
 *   grant_application  ->  `grants:<id>`             (GrantWorkspaceV2 hydrates
 *                                                     its selection from this
 *                                                     through parseSelectionFromTab)
 *   program            ->  `programs:workspace:<id>` (PROGRAM_WORKSPACE_TAB_PREFIX,
 *                                                     parsed by
 *                                                     parseProgramIdFromWorkspaceTab)
 *
 * Anything else would stage an address that `clampActiveSubTab` silently
 * rewrites to the workspace's first sub-tab, which is the exact
 * stage-then-quietly-land-elsewhere failure the navigate catalog was rebuilt to
 * end. Adding a third kind means first giving that record a real route, then
 * adding it here, and the open-record tool test suite pins the pair so the
 * list cannot grow by wishful thinking.
 *
 * THE ID IS A POINTER, NEVER A PERMISSION. `stage()` is PURE: it validates the
 * uuid SHAPE and builds an address. It does not read the row, so it cannot know
 * whether the record exists or belongs to the caller, and it does not need to.
 * The workspace body loads the record under the viewer's own RLS, so a forged,
 * stale or cross-tenant id lands on that body's not-found state and discloses
 * nothing. This is the same contract `parsePageEntityId` already carries for the
 * inbound `pageEntityId`, stated once more here because the direction is
 * reversed and the reader deserves to know why an unvalidated id is safe.
 *
 * Pure constants + pure factory. No I/O, no DB, no env reads. No `any`. No em
 * dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import type { AgentActionTool } from './types.ts';

/** The tool name the model sees (also the staged action's capability label). */
export const OPEN_RECORD_TOOL_NAME = 'open_record' as const;

/**
 * Record id shape. Verified against production 2026-09-04:
 * `nonprofit_grant_applications.id` and `nonprofit_programs.id` are both `uuid`.
 * Matching the shape is also what keeps a sub-tab id ("applications") from ever
 * being staged as a record address.
 */
const RECORD_ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One openable record kind: how the model names it, and where it lives. */
interface OpenableRecord {
  /** The enum value the model picks. */
  readonly kind: string;
  /** Human label used in the intent line and the summary. */
  readonly label: string;
  /** Build the dashboard tab address for one id. */
  readonly address: (id: string) => string;
  /** What the user will be looking at, for the narration contract. */
  readonly line: string;
}

/**
 * The openable kinds, in the order the model sees them. Keep this list honest:
 * an entry here is a promise that the client routes that address to that
 * record, and the test file holds each one to its real client parser.
 */
export const OPENABLE_RECORDS: readonly OpenableRecord[] = Object.freeze([
  {
    kind: 'grant_application',
    label: 'grant application',
    address: (id: string) => `grants:${id}`,
    line: 'the single-grant workspace, with its requirements, draft, review and audit stages',
  },
  {
    kind: 'program',
    label: 'program',
    address: (id: string) => `programs:workspace:${id}`,
    line: 'the Program Workspace, with its spine, artifacts and outcomes',
  },
]);

const BY_KIND: ReadonlyMap<string, OpenableRecord> = new Map(
  OPENABLE_RECORDS.map((entry) => [entry.kind, entry]),
);

/** The kinds the model may pick, for the schema enum and the correction hint. */
export const OPENABLE_RECORD_KINDS: readonly string[] = OPENABLE_RECORDS.map((entry) => entry.kind);

/**
 * Build the single open-record ACTION tool. `stage()` never throws: an unknown
 * kind or a malformed id returns `ok: false` with the allowed kinds, so the
 * model self-corrects in-turn rather than silently losing the action.
 */
export function createOpenRecordTool(): AgentActionTool {
  const kindList = OPENABLE_RECORD_KINDS.join(', ');
  return {
    capabilityName: OPEN_RECORD_TOOL_NAME,
    risk: 'read_only',
    tool: {
      name: OPEN_RECORD_TOOL_NAME,
      description:
        'Stage opening ONE specific record on the user screen (they approve it, or it runs ' +
        'as a safe auto step; you never move them yourself). Use it when your answer is ' +
        'about a particular grant application or program and the user would want to look at ' +
        `it. Kinds: ${kindList}. The id must be the real record id you read this turn with ` +
        'your read tools; never guess one, and never pass a window or section name here ' +
        '(use navigate_user for those). Stage AT MOST ONE navigation per turn, counting ' +
        'navigate_user, and say in your answer which record you are opening and why.',
      inputSchema: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: [...OPENABLE_RECORD_KINDS],
            description: 'Which kind of record to open.',
          },
          recordId: {
            type: 'string',
            description: 'The record id exactly as your read tool returned it.',
          },
          label: {
            type: 'string',
            description:
              'How the user knows this record ("the Hewlett application"), for the button.',
          },
          reason: {
            type: 'string',
            description: 'One short clause on why, shown to the user with the action.',
          },
        },
        required: ['kind', 'recordId'],
        additionalProperties: false,
      },
    },
    stage: (args) => {
      const rawKind = typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : '';
      const entry = BY_KIND.get(rawKind);
      if (!entry) {
        return Promise.resolve({
          ok: false,
          action: null,
          payload: {
            error: `"${rawKind || '(empty)'}" is not a kind of record Phil can open.`,
            allowedKinds: [...OPENABLE_RECORD_KINDS],
          },
        });
      }
      const recordId = typeof args.recordId === 'string' ? args.recordId.trim() : '';
      if (!RECORD_ID_SHAPE.test(recordId)) {
        return Promise.resolve({
          ok: false,
          action: null,
          payload: {
            error:
              `"${recordId || '(empty)'}" is not a record id. Pass the id your read tool ` +
              'returned, not a name, a window or a section.',
            allowedKinds: [...OPENABLE_RECORD_KINDS],
          },
        });
      }
      const rawLabel = typeof args.label === 'string' ? args.label.trim().slice(0, 80) : '';
      const label = rawLabel.length > 0 ? rawLabel : `this ${entry.label}`;
      const reason = typeof args.reason === 'string' ? args.reason.trim().slice(0, 140) : '';
      const target = entry.address(recordId);
      const action: TaskActionV1 = {
        taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
        stepIndex: 0,
        intent: reason.length > 0 ? reason : `Open ${label}`,
        actionKind: 'navigate',
        target,
        args: { label: `Open ${label}` },
        risk: 'read_only',
      };
      return Promise.resolve({
        ok: true,
        action,
        payload: {
          staged: true,
          target,
          summary:
            `Staged opening ${label}. In your answer, tell the user you are opening it and ` +
            `what they will see: ${entry.line}.`,
        },
      });
    },
  };
}
