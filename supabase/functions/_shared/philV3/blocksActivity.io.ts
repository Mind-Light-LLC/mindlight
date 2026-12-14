/**
 * Phil v3 thread-contract block validators (Edge / Deno runtime): the `activity`
 * block and the hand-off fields of a `block`-tone callout.
 *
 * Split out of `blocks.io.ts` so that file does not grow. Same `<x>.io.ts`
 * posture: pure, no I/O, no provider, no DB, no `any`. Every input field is
 * treated as unknown because blocks arrive from tool output and the wire, so a
 * malformed entry is dropped and an over-long one is clamped, never emitted
 * unbounded.
 *
 * Nothing emits either shape yet (T20 builds the activity block, T21 the
 * `block` callout), so this lands inert.
 */

import { isPhilV3Citation, type PhilV3Citation } from './citation.ts';
import type {
  PhilV3ActivityBlock,
  PhilV3ActivityChange,
  PhilV3ActivityItem,
  PhilV3ActivityPerson,
  PhilV3ActivityRecordRef,
  PhilV3ActivitySpan,
  PhilV3CalloutBlock,
  PhilV3CalloutPerson,
} from './envelope.ts';

/**
 * Bounds for the activity block. The client mirror in
 * `boundActivityBlockClient.ts` duplicates these numbers, and both test files
 * pin them, so drift fails loudly.
 */
export const ACTIVITY_CAPS = {
  /** Max items in one block. Matches the teammate tool's own item cap. */
  maxItems: 40,
  personNameMax: 80,
  personRoleMax: 80,
  initialsMax: 3,
  idMax: 64,
  spanLabelMax: 80,
  /** An ISO 8601 timestamp with offset fits in 40. */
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

/** Bounds for the hand-off fields of a `block`-tone callout. Mirrored on the client. */
export const CALLOUT_HANDOFF_CAPS = {
  /** People named on one refusal. More than this is a list, not a hand-off. */
  maxWho: 6,
  whoNameMax: 80,
  whoRoleMax: 80,
  idMax: 64,
  whereMax: 80,
  reasonCodeMax: 40,
} as const;

/** Shape of a reason code: a lower-case machine key such as `refund_gift`. */
export const CALLOUT_REASON_CODE_RE = /^[a-z][a-z0-9_]{0,39}$/;

/** Clamp a non-empty string, or return undefined for anything else. Pure. */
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

/** A timestamp is kept only when it parses, so the renderer never formats garbage. */
function isoText(value: unknown): string | undefined {
  const bounded = text(value, ACTIVITY_CAPS.isoMax);
  return bounded !== undefined && !Number.isNaN(Date.parse(bounded)) ? bounded : undefined;
}

function boundCitations(value: unknown): PhilV3Citation[] {
  if (!Array.isArray(value)) return [];
  const out: PhilV3Citation[] = [];
  for (const raw of value) {
    if (!isPhilV3Citation(raw)) continue;
    out.push(raw);
    if (out.length >= ACTIVITY_CAPS.maxCitations) break;
  }
  return out;
}

function boundPerson(value: unknown): PhilV3ActivityPerson | null {
  const raw = asRecord(value);
  const name = text(raw?.name, ACTIVITY_CAPS.personNameMax);
  if (!raw || !name) return null;
  const person: PhilV3ActivityPerson = { name };
  const role = text(raw.role, ACTIVITY_CAPS.personRoleMax);
  if (role) person.role = role;
  const initials = text(raw.initials, ACTIVITY_CAPS.initialsMax);
  if (initials) person.initials = initials;
  const profileId = text(raw.profileId, ACTIVITY_CAPS.idMax);
  if (profileId) person.profileId = profileId;
  return person;
}

function boundSpan(value: unknown): PhilV3ActivitySpan | undefined {
  const raw = asRecord(value);
  const label = text(raw?.label, ACTIVITY_CAPS.spanLabelMax);
  if (!raw || !label) return undefined;
  const span: PhilV3ActivitySpan = { label };
  const since = isoText(raw.since);
  if (since) span.since = since;
  const until = isoText(raw.until);
  if (until) span.until = until;
  return span;
}

function boundChangeValue(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  return value.length > ACTIVITY_CAPS.changeValueMax
    ? value.slice(0, ACTIVITY_CAPS.changeValueMax)
    : value;
}

function boundChanges(value: unknown): PhilV3ActivityChange[] {
  if (!Array.isArray(value)) return [];
  const out: PhilV3ActivityChange[] = [];
  for (const entry of value) {
    const raw = asRecord(entry);
    const field = text(raw?.field, ACTIVITY_CAPS.changeFieldMax);
    if (!raw || !field) continue;
    const change: PhilV3ActivityChange = { field };
    const before = boundChangeValue(raw.before);
    if (before !== undefined) change.before = before;
    const after = boundChangeValue(raw.after);
    if (after !== undefined) change.after = after;
    out.push(change);
    if (out.length >= ACTIVITY_CAPS.maxChangesPerItem) break;
  }
  return out;
}

function boundRecord(value: unknown): PhilV3ActivityRecordRef | undefined {
  const raw = asRecord(value);
  const entityType = text(raw?.entityType, ACTIVITY_CAPS.entityTypeMax);
  const entityId = text(raw?.entityId, ACTIVITY_CAPS.idMax);
  if (!raw || !entityType || !entityId) return undefined;
  const record: PhilV3ActivityRecordRef = { entityType, entityId };
  const sourceRowId = text(raw.sourceRowId, ACTIVITY_CAPS.idMax);
  if (sourceRowId) record.sourceRowId = sourceRowId;
  const label = text(raw.label, ACTIVITY_CAPS.recordLabelMax);
  if (label) record.label = label;
  return record;
}

/** An item missing its time, verb or object says nothing true, so it is dropped. */
function boundItem(value: unknown): PhilV3ActivityItem | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const at = isoText(raw.at);
  const verb = text(raw.verb, ACTIVITY_CAPS.verbMax);
  const object = text(raw.object, ACTIVITY_CAPS.objectMax);
  if (!at || !verb || !object) return null;
  const item: PhilV3ActivityItem = { at, verb, object };
  const workspace = text(raw.workspace, ACTIVITY_CAPS.workspaceMax);
  if (workspace) item.workspace = workspace;
  const note = text(raw.note, ACTIVITY_CAPS.noteMax);
  if (note) item.note = note;
  if (raw.by === 'person' || raw.by === 'phil') item.by = raw.by;
  const changes = boundChanges(raw.changes);
  if (changes.length > 0) item.changes = changes;
  const record = boundRecord(raw.record);
  if (record) item.record = record;
  return item;
}

/**
 * Bound an activity block: clamp every string, cap every list, drop malformed
 * items, changes and record refs. Always returns a bounded block, which may name
 * no person or keep no item; `validateActivityBlock` decides whether it is
 * usable. Pure; never throws.
 */
export function boundActivityBlock(block: PhilV3ActivityBlock): PhilV3ActivityBlock {
  const raw = asRecord(block) ?? {};
  const items: PhilV3ActivityItem[] = [];
  for (const entry of Array.isArray(raw.items) ? raw.items : []) {
    const item = boundItem(entry);
    if (item) items.push(item);
    if (items.length >= ACTIVITY_CAPS.maxItems) break;
  }
  const out: PhilV3ActivityBlock = {
    kind: 'activity',
    person: boundPerson(raw.person) ?? { name: '' },
    items,
  };
  const span = boundSpan(raw.span);
  if (span) out.span = span;
  const footnote = text(raw.footnote, ACTIVITY_CAPS.footnoteMax);
  if (footnote) out.footnote = footnote;
  const citations = boundCitations(raw.citations);
  if (citations.length > 0) out.citations = citations;
  return out;
}

/**
 * Validate and bound an activity block. Dropped (null) when it names no person
 * or keeps no item: an activity card with nothing in it would read as "they did
 * nothing", which the data never said. Pure; never throws.
 */
export function validateActivityBlock(block: PhilV3ActivityBlock): PhilV3ActivityBlock | null {
  if (!asRecord(block)) return null;
  const out = boundActivityBlock(block);
  return out.person.name.length > 0 && out.items.length > 0 ? out : null;
}

function boundWho(value: unknown): PhilV3CalloutPerson[] {
  if (!Array.isArray(value)) return [];
  const out: PhilV3CalloutPerson[] = [];
  for (const entry of value) {
    const raw = asRecord(entry);
    const name = text(raw?.name, CALLOUT_HANDOFF_CAPS.whoNameMax);
    if (!raw || !name) continue;
    const person: PhilV3CalloutPerson = { name };
    const role = text(raw.role, CALLOUT_HANDOFF_CAPS.whoRoleMax);
    if (role) person.role = role;
    const profileId = text(raw.profileId, CALLOUT_HANDOFF_CAPS.idMax);
    if (profileId) person.profileId = profileId;
    out.push(person);
    if (out.length >= CALLOUT_HANDOFF_CAPS.maxWho) break;
  }
  return out;
}

/**
 * Copy the bounded hand-off fields (`who`, `where`, `reasonCode`) from a raw
 * callout onto a bounded one. Malformed `who` entries are dropped; a reason code
 * that is not a machine key is dropped rather than shown. Mutates `target` only.
 */
export function boundCalloutHandoff(source: PhilV3CalloutBlock, target: PhilV3CalloutBlock): void {
  const raw = asRecord(source);
  if (!raw) return;
  const who = boundWho(raw.who);
  if (who.length > 0) target.who = who;
  const where = text(raw.where, CALLOUT_HANDOFF_CAPS.whereMax);
  if (where) target.where = where;
  const reasonCode = text(raw.reasonCode, CALLOUT_HANDOFF_CAPS.reasonCodeMax);
  if (reasonCode && CALLOUT_REASON_CODE_RE.test(reasonCode)) target.reasonCode = reasonCode;
}
