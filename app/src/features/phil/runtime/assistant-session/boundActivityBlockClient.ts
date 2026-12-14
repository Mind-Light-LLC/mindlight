import type {
  PhilActivityBlock,
  PhilActivityChange,
  PhilActivityItem,
  PhilActivityPerson,
  PhilActivityRecordRef,
  PhilActivitySpan,
  PhilCalloutBlock,
  PhilCalloutPerson,
} from '@/types/philEnvelope';

/**
 * Render-edge bounding for the thread-contract block shapes: the `activity`
 * block and the `callout` block, including the hand-off fields (`who`, `where`,
 * `reasonCode`) of a `block`-tone callout.
 *
 * The Edge `blocksActivity.io.ts` bounds these on emit; this re-bounds them on
 * ingest, the same posture as `boundBlocksClient.ts` (which dispatches here so it
 * stays under the line cap). The caps are DUPLICATED from the Edge, never
 * imported across runtimes, and `boundActivityBlockClient.test.ts` pins them to
 * the Edge numbers so drift fails loudly.
 *
 * No `any`.
 */

/** Mirror of the Edge `ACTIVITY_CAPS`. */
export const ACTIVITY_CAPS_CLIENT = {
  maxItems: 40,
  personNameMax: 80,
  personRoleMax: 80,
  initialsMax: 3,
  idMax: 64,
  spanLabelMax: 80,
  isoMax: 40,
  verbMax: 40,
  objectMax: 160,
  workspaceMax: 40,
  noteMax: 280,
  maxChangesPerItem: 4,
  changeFieldMax: 60,
  changeValueMax: 200,
  entityTypeMax: 40,
  recordLabelMax: 120,
  footnoteMax: 280,
  maxCitations: 8,
} as const;

/** Mirror of the Edge `CALLOUT_HANDOFF_CAPS`. */
export const CALLOUT_HANDOFF_CAPS_CLIENT = {
  maxWho: 6,
  whoNameMax: 80,
  whoRoleMax: 80,
  idMax: 64,
  whereMax: 80,
  reasonCodeMax: 40,
} as const;

const REASON_CODE_RE = /^[a-z][a-z0-9_]{0,39}$/;

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isoText(value: unknown): string | undefined {
  const bounded = text(value, ACTIVITY_CAPS_CLIENT.isoMax);
  return bounded !== undefined && !Number.isNaN(Date.parse(bounded)) ? bounded : undefined;
}

function boundPerson(value: unknown): PhilActivityPerson | null {
  const raw = asRecord(value);
  const name = text(raw?.name, ACTIVITY_CAPS_CLIENT.personNameMax);
  if (!raw || !name) return null;
  const person: PhilActivityPerson = { name };
  const role = text(raw.role, ACTIVITY_CAPS_CLIENT.personRoleMax);
  if (role) person.role = role;
  const initials = text(raw.initials, ACTIVITY_CAPS_CLIENT.initialsMax);
  if (initials) person.initials = initials;
  const profileId = text(raw.profileId, ACTIVITY_CAPS_CLIENT.idMax);
  if (profileId) person.profileId = profileId;
  return person;
}

function boundSpan(value: unknown): PhilActivitySpan | undefined {
  const raw = asRecord(value);
  const label = text(raw?.label, ACTIVITY_CAPS_CLIENT.spanLabelMax);
  if (!raw || !label) return undefined;
  const span: PhilActivitySpan = { label };
  const since = isoText(raw.since);
  if (since) span.since = since;
  const until = isoText(raw.until);
  if (until) span.until = until;
  return span;
}

function boundChangeValue(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  return value.length > ACTIVITY_CAPS_CLIENT.changeValueMax
    ? value.slice(0, ACTIVITY_CAPS_CLIENT.changeValueMax)
    : value;
}

function boundChanges(value: unknown): PhilActivityChange[] {
  if (!Array.isArray(value)) return [];
  const out: PhilActivityChange[] = [];
  for (const entry of value) {
    const raw = asRecord(entry);
    const field = text(raw?.field, ACTIVITY_CAPS_CLIENT.changeFieldMax);
    if (!raw || !field) continue;
    const change: PhilActivityChange = { field };
    const before = boundChangeValue(raw.before);
    if (before !== undefined) change.before = before;
    const after = boundChangeValue(raw.after);
    if (after !== undefined) change.after = after;
    out.push(change);
    if (out.length >= ACTIVITY_CAPS_CLIENT.maxChangesPerItem) break;
  }
  return out;
}

function boundRecord(value: unknown): PhilActivityRecordRef | undefined {
  const raw = asRecord(value);
  const entityType = text(raw?.entityType, ACTIVITY_CAPS_CLIENT.entityTypeMax);
  const entityId = text(raw?.entityId, ACTIVITY_CAPS_CLIENT.idMax);
  if (!raw || !entityType || !entityId) return undefined;
  const record: PhilActivityRecordRef = { entityType, entityId };
  const sourceRowId = text(raw.sourceRowId, ACTIVITY_CAPS_CLIENT.idMax);
  if (sourceRowId) record.sourceRowId = sourceRowId;
  const label = text(raw.label, ACTIVITY_CAPS_CLIENT.recordLabelMax);
  if (label) record.label = label;
  return record;
}

function boundItem(value: unknown): PhilActivityItem | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const at = isoText(raw.at);
  const verb = text(raw.verb, ACTIVITY_CAPS_CLIENT.verbMax);
  const object = text(raw.object, ACTIVITY_CAPS_CLIENT.objectMax);
  if (!at || !verb || !object) return null;
  const item: PhilActivityItem = { at, verb, object };
  const workspace = text(raw.workspace, ACTIVITY_CAPS_CLIENT.workspaceMax);
  if (workspace) item.workspace = workspace;
  const note = text(raw.note, ACTIVITY_CAPS_CLIENT.noteMax);
  if (note) item.note = note;
  if (raw.by === 'person' || raw.by === 'phil') item.by = raw.by;
  const changes = boundChanges(raw.changes);
  if (changes.length > 0) item.changes = changes;
  const record = boundRecord(raw.record);
  if (record) item.record = record;
  return item;
}

/**
 * Re-bound a received activity block. Returns null (drop) when it names no
 * person or keeps no item, the same rule the Edge applies. Citations are
 * length-capped only; the citation pill shape-guards each one. Pure; never throws.
 */
export function boundActivityBlockClient(block: PhilActivityBlock): PhilActivityBlock | null {
  const raw = asRecord(block);
  if (!raw) return null;
  const person = boundPerson(raw.person);
  if (!person) return null;
  const items: PhilActivityItem[] = [];
  for (const entry of Array.isArray(raw.items) ? raw.items : []) {
    const item = boundItem(entry);
    if (item) items.push(item);
    if (items.length >= ACTIVITY_CAPS_CLIENT.maxItems) break;
  }
  if (items.length === 0) return null;
  const out: PhilActivityBlock = { kind: 'activity', person, items };
  const span = boundSpan(raw.span);
  if (span) out.span = span;
  const footnote = text(raw.footnote, ACTIVITY_CAPS_CLIENT.footnoteMax);
  if (footnote) out.footnote = footnote;
  if (Array.isArray(block.citations) && block.citations.length > 0) {
    out.citations = block.citations.slice(0, ACTIVITY_CAPS_CLIENT.maxCitations);
  }
  return out;
}

function boundWho(value: unknown): PhilCalloutPerson[] {
  if (!Array.isArray(value)) return [];
  const out: PhilCalloutPerson[] = [];
  for (const entry of value) {
    const raw = asRecord(entry);
    const name = text(raw?.name, CALLOUT_HANDOFF_CAPS_CLIENT.whoNameMax);
    if (!raw || !name) continue;
    const person: PhilCalloutPerson = { name };
    const role = text(raw.role, CALLOUT_HANDOFF_CAPS_CLIENT.whoRoleMax);
    if (role) person.role = role;
    const profileId = text(raw.profileId, CALLOUT_HANDOFF_CAPS_CLIENT.idMax);
    if (profileId) person.profileId = profileId;
    out.push(person);
    if (out.length >= CALLOUT_HANDOFF_CAPS_CLIENT.maxWho) break;
  }
  return out;
}

/**
 * Re-bound a callout's hand-off fields in place: malformed `who` entries are
 * dropped, `where` is clamped, and a reason code that is not a machine key is
 * removed. A callout without these fields is left exactly as it was.
 */
export function boundCalloutHandoffClient(callout: PhilCalloutBlock): void {
  const raw = callout as unknown as Record<string, unknown>;
  if ('who' in raw) {
    const who = boundWho(raw.who);
    if (who.length > 0) callout.who = who;
    else delete callout.who;
  }
  if ('where' in raw) {
    const where = text(raw.where, CALLOUT_HANDOFF_CAPS_CLIENT.whereMax);
    if (where) callout.where = where;
    else delete callout.where;
  }
  if ('reasonCode' in raw) {
    const code = text(raw.reasonCode, CALLOUT_HANDOFF_CAPS_CLIENT.reasonCodeMax);
    if (code && REASON_CODE_RE.test(code)) callout.reasonCode = code;
    else delete callout.reasonCode;
  }
}

/** The callout caps the render edge applies, passed in from `BLOCK_CAPS_CLIENT` so they live in one place. */
export interface CalloutClientCaps {
  readonly calloutBodyMax: number;
  readonly calloutTitleMax: number;
  readonly maxCitationsPerBlock: number;
}

function clampRaw(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/**
 * Re-bound a received callout: drop one with no body, clamp the body and title,
 * bound the hand-off fields, cap the citations. A callout without the new
 * fields comes out exactly as it did before they existed. Pure; never throws.
 */
export function boundCalloutBlockClient(
  block: PhilCalloutBlock,
  caps: CalloutClientCaps,
): PhilCalloutBlock | null {
  if (typeof block.body !== 'string' || block.body.trim().length === 0) return null;
  const out: PhilCalloutBlock = { ...block, body: clampRaw(block.body, caps.calloutBodyMax) };
  if (typeof block.title === 'string' && block.title.trim().length > 0) {
    out.title = clampRaw(block.title, caps.calloutTitleMax);
  }
  boundCalloutHandoffClient(out);
  if (Array.isArray(out.citations))
    out.citations = out.citations.slice(0, caps.maxCitationsPerBlock);
  return out;
}
