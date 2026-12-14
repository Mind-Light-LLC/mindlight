/**
 * Phil case_desk typed io + pure helpers (Edge / Deno runtime).
 *
 * Folds the raw case rows into the list a caseworker asks for ("who needs me this
 * morning") or the verification queue ("what is waiting in verification"). Every
 * reason is a domain rule a supervisor would recognise, never a model judgement:
 *   - a resident texted and nobody has answered yet (last message is inbound);
 *   - a required checklist item is past due, or due within three days;
 *   - an assistance payment is waiting for Finance approval;
 *   - a proof of eligibility is waiting for a named approver, or expires within 14 days.
 * Pure: no I/O. No em dashes.
 */

import type { PhilV3Citation } from '../mod.ts';
import type { CaseDeskRaw, CaseDeskView } from './caseDesk.port.ts';

export type CaseDeskReason =
  | 'unanswered_message'
  | 'checklist_overdue'
  | 'payment_awaiting_approval'
  | 'proof_pending_approval'
  | 'proof_expiring'
  | 'checklist_due_soon';

export interface CaseDeskItem {
  /** Short name: first name and last initial, or the household name. */
  name: string;
  reason: CaseDeskReason;
  detail: string;
  /** Sort key inside a reason: older or sooner first. */
  sortKey: string;
}

/** Most urgent first. A person appears once, under their most urgent reason. */
const REASON_ORDER: readonly CaseDeskReason[] = [
  'unanswered_message',
  'checklist_overdue',
  'payment_awaiting_approval',
  'proof_pending_approval',
  'proof_expiring',
  'checklist_due_soon',
];

const DUE_SOON_DAYS = 3;
const EXPIRING_DAYS = 14;
const UNANSWERED_WINDOW_DAYS = 14;
const MAX_ITEMS = 8;

const TRIAGE_CUES: readonly string[] = [
  'who needs me',
  'who needs my attention',
  'who should i see',
  'who should i call',
  'my caseload',
  'my cases',
  'cases need me',
  'cases need attention',
  'cases that need',
  'needs me this morning',
  'needs me today',
  'case triage',
  'what is on my plate',
  "what's on my plate",
  'quien me necesita',
  'quién me necesita',
  'mis casos',
];

const VERIFICATION_CUES: readonly string[] = [
  'verification queue',
  'waiting in verification',
  'waiting for verification',
  'pending verification',
  'proofs waiting',
  'proof of eligibility',
  'eligibility proofs',
  'income proofs',
  'receipts waiting',
  'proofs expiring',
  'expiring proofs',
  'needs approval in verification',
  'cola de verificación',
];

/** True when the message asks for the case desk; returns which view, or null. */
export function caseDeskViewFor(text: string): CaseDeskView | null {
  const lower = text.toLowerCase();
  if (VERIFICATION_CUES.some((cue) => lower.includes(cue))) return 'verification';
  if (TRIAGE_CUES.some((cue) => lower.includes(cue))) return 'triage';
  return null;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

/** "Maria G." from first and last name; falls back to the display name's words. */
export function shortName(p: {
  displayName: string;
  firstName: string | null;
  lastName: string | null;
}): string {
  const words = p.displayName.trim().split(/\s+/);
  const first = (p.firstName ?? words[0] ?? '').trim();
  const last = (p.lastName ?? words.slice(1).join(' ')).trim();
  const initial = last ? ` ${last.charAt(0).toUpperCase()}.` : '';
  return `${first || 'Resident'}${initial}`;
}

function ago(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function usd(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString('en-US')}`;
}

/**
 * Drop people and households a service-role read could see but the caller might not.
 * With a user-scoped (RLS) read the database already hid them; without one, every
 * restricted person, confidential program and restricted household is left out.
 */
function visibleSets(raw: CaseDeskRaw): { people: Set<string>; households: Set<string> } {
  const confidential = new Set(raw.programs.filter((p) => p.confidential).map((p) => p.id));
  const blocked = new Set<string>();
  if (!raw.userScoped) {
    for (const p of raw.people) if (p.restricted) blocked.add(p.id);
    for (const e of raw.enrollments) {
      if (e.programId && confidential.has(e.programId)) blocked.add(e.personId);
    }
  }
  const people = new Set(raw.people.map((p) => p.id).filter((id) => !blocked.has(id)));
  const households = new Set(
    raw.households
      .filter((h) => raw.userScoped || !h.restricted)
      .filter((h) =>
        raw.members.filter((m) => m.householdId === h.id).every((m) => !blocked.has(m.personId)),
      )
      .map((h) => h.id),
  );
  return { people, households };
}

function triageItems(
  raw: CaseDeskRaw,
  seen: { people: Set<string>; households: Set<string> },
  today: string,
): CaseDeskItem[] {
  const byPerson = new Map(raw.people.map((p) => [p.id, p]));
  const byHousehold = new Map(raw.households.map((h) => [h.id, h]));
  const items: CaseDeskItem[] = [];
  const latest = new Map<string, { direction: string; occurredAt: string }>();
  for (const m of raw.messages) {
    const prev = latest.get(m.personId);
    if (!prev || m.occurredAt > prev.occurredAt) latest.set(m.personId, m);
  }
  for (const [personId, m] of latest) {
    const person = byPerson.get(personId);
    if (!person || !seen.people.has(personId) || m.direction !== 'inbound') continue;
    const age = daysBetween(m.occurredAt, today);
    if (age > UNANSWERED_WINDOW_DAYS) continue;
    items.push({
      name: shortName(person),
      reason: 'unanswered_message',
      detail: `texted ${ago(age)} and has not had a reply`,
      sortKey: m.occurredAt,
    });
  }
  for (const c of raw.checklist) {
    const person = byPerson.get(c.personId);
    if (!person || !seen.people.has(c.personId)) continue;
    const overdue = c.dueOn < today;
    if (!overdue && c.dueOn > addDays(today, DUE_SOON_DAYS)) continue;
    items.push({
      name: shortName(person),
      reason: overdue ? 'checklist_overdue' : 'checklist_due_soon',
      detail: overdue ? `${c.label} was due ${c.dueOn}` : `${c.label} is due ${c.dueOn}`,
      sortKey: c.dueOn,
    });
  }
  for (const p of raw.payments) {
    const h = byHousehold.get(p.householdId);
    if (!h || !seen.households.has(h.id)) continue;
    items.push({
      name: h.displayName,
      reason: 'payment_awaiting_approval',
      detail: `${usd(p.amountCents)} to ${p.payeeName} is waiting for Finance approval`,
      sortKey: p.createdAt,
    });
  }
  return items;
}

function proofItems(
  raw: CaseDeskRaw,
  seen: { households: Set<string> },
  today: string,
): CaseDeskItem[] {
  const byHousehold = new Map(raw.households.map((h) => [h.id, h]));
  const items: CaseDeskItem[] = [];
  for (const r of raw.receipts) {
    const h = byHousehold.get(r.householdId);
    if (!h || !seen.households.has(h.id)) continue;
    if (r.status === 'pending') {
      items.push({
        name: h.displayName,
        reason: 'proof_pending_approval',
        detail: `proof of eligibility waiting for approval since ${r.createdAt.slice(0, 10)}`,
        sortKey: r.createdAt,
      });
    } else if (r.expiresAt && r.expiresAt.slice(0, 10) <= addDays(today, EXPIRING_DAYS)) {
      items.push({
        name: h.displayName,
        reason: 'proof_expiring',
        detail: `proof of eligibility expires ${r.expiresAt.slice(0, 10)}`,
        sortKey: r.expiresAt,
      });
    }
  }
  return items;
}

/** Fold raw rows into the ranked desk for one view. Pure and deterministic. */
export function foldCaseDesk(raw: CaseDeskRaw, view: CaseDeskView, today: string): CaseDeskItem[] {
  const seen = visibleSets(raw);
  const items = [
    ...(view === 'triage' ? triageItems(raw, seen, today) : []),
    ...proofItems(raw, seen, today),
  ];
  items.sort(
    (a, b) =>
      REASON_ORDER.indexOf(a.reason) - REASON_ORDER.indexOf(b.reason) ||
      a.sortKey.localeCompare(b.sortKey),
  );
  const once = new Set<string>();
  const unique = items.filter((i) => {
    if (once.has(i.name)) return false;
    once.add(i.name);
    return true;
  });
  return unique.slice(0, MAX_ITEMS);
}

/** The read name both views cite, so the answer traces to this desk read. */
export const CASE_DESK_READ = 'case_desk';

export function caseDeskCitation(view: CaseDeskView): PhilV3Citation {
  return { kind: 'aggregate', read: `${CASE_DESK_READ}:${view}` };
}

/** The answer text for one view. Never names a person the caller could not see. */
export function caseDeskText(
  items: readonly CaseDeskItem[],
  view: CaseDeskView,
  scope: 'mine' | 'org',
): string {
  if (items.length === 0) {
    if (view === 'verification') {
      return 'Nothing is waiting in verification right now: no proofs pending approval and none expiring in the next 14 days.';
    }
    return scope === 'mine'
      ? 'Nobody on your caseload needs you right now: no unanswered texts, nothing overdue, and no payments or proofs waiting.'
      : 'Nothing in the open cases needs attention right now.';
  }
  const head =
    view === 'verification'
      ? `${items.length} in the verification queue:`
      : scope === 'mine'
        ? `${items.length} on your caseload need you:`
        : `You have no cases assigned to you, so here is the whole agency (${items.length}):`;
  return [head, ...items.map((i) => `- ${i.name}: ${i.detail}.`)].join('\n');
}

export const CASE_DESK_FAILED_TEXT =
  'I could not load the case desk right now. Please try again in a moment.';

export const CASE_DESK_UNAVAILABLE_TEXT =
  'Case records are not set up in this workspace yet, so I cannot tell who needs you.';
