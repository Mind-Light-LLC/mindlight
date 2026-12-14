/**
 * A person corrects the values of a staged Phil proposal before approving it.
 *
 * WHY. A document-extracted amount or vendor that is slightly wrong has to be
 * fixable on the card itself. Before this, Edit withdrew the work item and asked
 * Phil to redraft, so a one-digit typo cost a whole new proposal.
 *
 * WHAT IT ALLOWS. Only the values of args the staged action already carries,
 * only scalars, never a reserved key (`__from`, `operation_key`), never the
 * target, the executor or the approval route. The item stays
 * `pending_approval` under the same route, so the same approver decides it.
 *
 * SAME VALIDATOR AS STAGING. The edited args pass the gates a fresh stage
 * passes: the capability's own input schema (`validateInput`, the MCP stage
 * check), the LAM TaskAction contract (`validateTaskAction`), and the stage
 * critic's block notes. A failure refuses the whole edit and writes nothing,
 * so an edit can never carry a value staging would have refused.
 *
 * PROVENANCE. Each accepted edit appends `{ at, by, changes: [{ key, from, to }] }`
 * to `draft_action.humanEdits`; nothing earlier is rewritten.
 *
 * Pure. No `any`, no em dashes.
 */
import { CAPABILITY_CATALOG } from '../world-model/registry/catalog.ts';
import { getCapabilityByName } from '../world-model/registry/resolve.ts';
import type { Capability } from '../world-model/registry/types.ts';
import { validateInput } from '../world-model/registry/validateInput.ts';
import { validateTaskAction } from '../lam/validateTaskAction.ts';
import { critiqueStage } from '../philV3/agent/stageCritic.ts';

type Row = Record<string, unknown>;
export type EditValue = string | number | boolean | null;

export interface StagedArgChange {
  key: string;
  from: EditValue;
  to: EditValue;
}

export interface HumanEditRecord {
  at: string;
  by: string;
  changes: StagedArgChange[];
}

export type ArgEditResult =
  { ok: true; draftAction: Row; changes: StagedArgChange[] } | { ok: false; error: string };

const MAX_EDITED_KEYS = 40;
const MAX_TEXT = 4000;
const RESERVED_KEYS = new Set(['operation_key']);

const isRecord = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isScalar = (value: unknown): value is EditValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value));

/** True for a key a person may edit: present, not reserved, not internal. */
export function isEditableArgKey(key: string): boolean {
  return key.trim().length > 0 && !key.startsWith('__') && !RESERVED_KEYS.has(key);
}

/** Parse the client's `edits` object into a bounded, scalar-only map. */
export function parseArgEdits(raw: unknown): Record<string, EditValue> | string {
  if (!isRecord(raw)) return 'Send the edited values as an object.';
  const entries = Object.entries(raw);
  if (entries.length === 0) return 'There is nothing to save: no value was changed.';
  if (entries.length > MAX_EDITED_KEYS) return 'Too many values changed in one edit.';
  const out: Record<string, EditValue> = {};
  for (const [key, value] of entries) {
    if (!isEditableArgKey(key)) return `"${key}" cannot be edited here.`;
    if (!isScalar(value)) return `"${key}" must be a single value.`;
    if (typeof value === 'string' && value.length > MAX_TEXT) return `"${key}" is too long.`;
    out[key] = value;
  }
  return out;
}

function stagedAction(draft: Row): Row | null {
  if (draft.kind !== 'phil_staged_action' && draft.kind !== 'phil_v3_staged_action') return null;
  return isRecord(draft.taskAction) ? draft.taskAction : null;
}

/** The args a schema check reads: the reserved keys staging adds are not inputs. */
function capabilityArgs(args: Row): Row {
  return Object.fromEntries(Object.entries(args).filter(([key]) => !key.startsWith('__')));
}

/**
 * Apply a person's edits to a staged draft. Refuses, changing nothing, when the
 * draft is not an editable staged action, a key is new or reserved, or the
 * edited args fail any check a fresh stage runs.
 */
export function reviseStagedArgs(
  draft: unknown,
  rawEdits: unknown,
  editorId: string,
  now: Date = new Date(),
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
): ArgEditResult {
  if (!isRecord(draft)) return { ok: false, error: 'This proposal has nothing to edit.' };
  const action = stagedAction(draft);
  if (!action || typeof action.target !== 'string') {
    return { ok: false, error: 'This proposal cannot be edited here. Ask Phil to redraft it.' };
  }
  const edits = parseArgEdits(rawEdits);
  if (typeof edits === 'string') return { ok: false, error: edits };

  const args = isRecord(action.args) ? action.args : {};
  const changes: StagedArgChange[] = [];
  for (const [key, to] of Object.entries(edits)) {
    if (!Object.prototype.hasOwnProperty.call(args, key)) {
      return { ok: false, error: `"${key}" is not part of this proposal.` };
    }
    const from = args[key];
    if (!isScalar(from)) return { ok: false, error: `"${key}" cannot be edited here.` };
    if (from !== to) changes.push({ key, from, to });
  }
  if (changes.length === 0) {
    return { ok: false, error: 'There is nothing to save: no value was changed.' };
  }

  const nextArgs: Row = { ...args };
  for (const change of changes) nextArgs[change.key] = change.to;

  const cap = getCapabilityByName(action.target, catalog);
  if (!cap) {
    return { ok: false, error: 'This proposal cannot be edited here. Ask Phil to redraft it.' };
  }
  const schema = validateInput(capabilityArgs(nextArgs), cap.input);
  if (schema.ok === false) return { ok: false, error: schema.error };
  const nextAction = { ...action, args: nextArgs };
  const contract = validateTaskAction(nextAction);
  if (contract.ok === false) return { ok: false, error: contract.errors.join('; ') };
  const critic = critiqueStage(action.target, capabilityArgs(nextArgs), now);
  if (critic.verdict === 'block') return { ok: false, error: critic.notes.join('; ') };

  const priorEdits = Array.isArray(draft.humanEdits) ? draft.humanEdits : [];
  const record: HumanEditRecord = { at: now.toISOString(), by: editorId, changes };
  const draftAction: Row = {
    ...draft,
    taskAction: nextAction,
    humanEdits: [...priorEdits, record],
  };
  // The client handler path reads `payload` (workItemBridge.buildDraftAction):
  // it must carry the same edited values, or Approve would run the original.
  if (isRecord(draft.payload)) {
    const payload: Row = { ...draft.payload };
    for (const change of changes) payload[change.key] = change.to;
    draftAction.payload = payload;
  }
  return { ok: true, draftAction, changes };
}
