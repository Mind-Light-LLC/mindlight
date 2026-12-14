/**
 * Pure derivation for the Outreach "Sent & Pending" surface.
 *
 * Two truthful read models over EXISTING governed sources — no new backend:
 *   - Approval queue: the org's pending `phil_work_items` that are comms sends
 *     (`capability_key === 'communications.send'`, i.e. `stewardship-send` /
 *     `letter-send`), as returned by `intelligenceApi.listWorkItems`.
 *   - Recent activity: the Knowledge Hub governance feed
 *     (`orgActivityApi.listOrgActivity`), filtered to the same comms capability.
 *
 * PROVENANCE follows the same rule. A draft says where it came from only when
 * the work item records it: `trace.origin` when the caller named itself (an
 * automation passes its rule name), else the presence of a `conversation_id`,
 * which proves the draft was produced inside a Phil thread. When neither is
 * there the row says nothing extra rather than guessing, because a draft
 * mislabelled "from an automation" is worse than one labelled only "Phil
 * drafted this". Older drafts predate the field and land in exactly that case.
 *
 * HONESTY CONTRACT (the load-bearing rule of this surface): the shapes below can
 * only carry what the system actually records — recipient, subject, kind,
 * timestamp, actor, and lifecycle status. There is deliberately NO field for
 * open rate, click rate, or any engagement metric, because none is tracked. A
 * fabricated "62% open" would be a lie; it is impossible to express here.
 */
import type { OrgActivityRow } from '@api';

/** The capability key `stewardship-send`, `letter-send` and `mailer-send` carry. */
export const COMMS_CAPABILITY_KEY = 'communications.send';

/** Which comms draft a work item is — derived, never invented. */
export type OutreachActionKind = 'stewardship' | 'letter' | 'mailer' | 'unknown';

/** Truthful lifecycle status of a recorded comms action. */
export type OutreachState = 'drafts' | 'waiting' | 'sent';
export type OutreachStatus = 'sent' | 'awaiting_approval' | 'approved' | 'rejected' | 'other';

/** A pending Phil-drafted comms send awaiting a human's approval. */
export interface OutreachApprovalItem {
  /** `phil_work_items.id`. */
  id: string;
  kind: OutreachActionKind;
  kindLabel: string;
  /** Recipient email from the draft payload, or null when not on the draft. */
  recipient: string | null;
  /** Subject line from the draft payload, or null when not on the draft. */
  subject: string | null;
  /** Work-item title fallback (used when subject is absent). */
  title: string;
  /** Mailer only: how many reviewed messages the draft carries. Null otherwise. */
  recipientCount: number | null;
  /** Mailer only: the audience the sender picked ("Segment: Major donors"). */
  audienceLabel: string | null;
  /** Optimistic-concurrency token for reject. */
  entityVersion: number | null;
  createdAt: string | null;
  /** Where this draft came from, or null when nothing records it. */
  origin: OutreachOrigin | null;
}

/** What produced a draft, derived and never invented. */
export interface OutreachOrigin {
  kind: 'automation' | 'chat' | 'manual';
  /** Shown after "Phil drafted this". Already human-readable. */
  label: string;
}

/** One recorded comms action in the activity feed (status only, no metrics). */
export interface OutreachActivityItem {
  /** Dedupe key: the linked work-item id when present, else the event id. */
  id: string;
  status: OutreachStatus;
  statusLabel: string;
  occurredAt: string;
  actorName: string | null;
  isAgent: boolean;
}

const KIND_LABEL: Record<OutreachActionKind, string> = {
  stewardship: 'Donor stewardship note',
  letter: 'Letter',
  mailer: 'Donor mailer',
  unknown: 'Outreach email',
};

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function resolveKind(actionName: string | null, assistantKey: string | null): OutreachActionKind {
  if (actionName === 'stewardship-send' || assistantKey === 'stewardship') return 'stewardship';
  if (actionName === 'letter-send' || assistantKey === 'letter') return 'letter';
  if (actionName === 'mailer-send' || assistantKey === 'mailer') return 'mailer';
  return 'unknown';
}

/**
 * Narrow raw `phil_work_items` rows to the pending comms sends this surface owns.
 * Only rows carrying the comms capability key survive; recipient/subject are read
 * from the draft payload and left null when absent (never faked).
 */
/**
 * Where a draft came from, in order of how much the record actually proves.
 *
 * 1. `trace.origin` — the caller named itself. An automation passes its rule
 *    name, so the approver reads the rule they wrote.
 * 2. `conversation_id` — no name, but the draft demonstrably came out of a Phil
 *    thread, which is enough to say so.
 * 3. Nothing. Return null and let the row stay at "Phil drafted this".
 */
export function deriveOrigin(rec: Record<string, unknown>): OutreachOrigin | null {
  const trace = asRecord(rec.trace);
  const recorded = trace ? asRecord(trace.origin) : null;
  const label = recorded ? asString(recorded.label) : null;
  const kind = recorded ? asString(recorded.kind) : null;
  if (label && (kind === 'automation' || kind === 'chat' || kind === 'manual')) {
    return { kind, label };
  }
  // "your chat", not "a chat with Phil": the line this lands in already opens
  // with "Phil drafted this", so the full sentence read "Phil drafted this ·
  // from a chat with Phil". Caught by rendering the surface, not by a test.
  if (asString(rec.conversation_id)) return { kind: 'chat', label: 'your chat' };
  return null;
}

export function deriveApprovalItems(rawItems: readonly unknown[]): OutreachApprovalItem[] {
  const items: OutreachApprovalItem[] = [];
  for (const raw of rawItems) {
    const rec = asRecord(raw);
    if (!rec) continue;
    if (asString(rec.capability_key) !== COMMS_CAPABILITY_KEY) continue;
    const id = asString(rec.id);
    if (!id) continue;

    const draft = asRecord(rec.draft_action);
    const payload = draft ? asRecord(draft.payload) : null;
    const actionName = draft ? asString(draft.actionName) : null;
    const assistantKey = asString(rec.assistant_key);
    const kind = resolveKind(actionName, assistantKey);
    // Mailer drafts carry reviewed, pre-rendered messages; the count and the
    // audience label are read from the draft, never invented.
    const messages = kind === 'mailer' && payload ? payload.messages : null;
    const recipientCount = Array.isArray(messages) ? messages.length : null;

    items.push({
      id,
      kind,
      kindLabel: KIND_LABEL[kind],
      recipient: payload ? asString(payload.to) : null,
      subject: payload ? asString(payload.subject) : null,
      title: asString(rec.title) ?? 'Outreach draft',
      recipientCount,
      audienceLabel: payload ? asString(payload.audienceLabel) : null,
      entityVersion: asNumber(rec.entity_version),
      createdAt: asString(rec.created_at),
      origin: deriveOrigin(rec),
    });
  }
  return items;
}

export function mapStatus(raw: string | null): OutreachStatus {
  switch (raw) {
    case 'executed':
    case 'completed':
      return 'sent';
    case 'pending_approval':
      return 'awaiting_approval';
    case 'approved':
      return 'approved';
    case 'rejected':
      return 'rejected';
    default:
      return 'other';
  }
}

function prettify(raw: string | null): string {
  if (!raw) return 'Recorded';
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function statusLabel(raw: string | null): string {
  switch (mapStatus(raw)) {
    case 'sent':
      return 'Sent';
    case 'awaiting_approval':
      return 'Awaiting approval';
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    default:
      return prettify(raw);
  }
}

/** Newest-first, id-stable tiebreak. */
function byRecency(a: OutreachActivityItem, b: OutreachActivityItem): number {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt < b.occurredAt ? 1 : -1;
  return a.id.localeCompare(b.id);
}

/**
 * Reduce governance feed rows to one recorded comms action apiece. Rows are
 * filtered to the comms capability, deduped by the linked work item (newest event
 * wins), and mapped to a truthful status. No engagement metric is derived.
 */
export function deriveActivityItems(rows: readonly OrgActivityRow[]): OutreachActivityItem[] {
  const byKey = new Map<string, OutreachActivityItem>();
  for (const row of rows) {
    if (row.capabilityKey !== COMMS_CAPABILITY_KEY) continue;
    const key = row.targetId ?? row.id;
    const item: OutreachActivityItem = {
      id: key,
      status: mapStatus(row.status),
      statusLabel: statusLabel(row.status),
      occurredAt: row.occurredAt,
      actorName: row.actor?.fullName ?? null,
      isAgent: row.isAgent,
    };
    const existing = byKey.get(key);
    if (!existing || item.occurredAt > existing.occurredAt) byKey.set(key, item);
  }
  return [...byKey.values()].sort(byRecency);
}
