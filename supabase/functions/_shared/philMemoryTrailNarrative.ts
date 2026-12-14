/**
 * Turn Trail events into something the consolidator can read.
 *
 * Nightly consolidation has always read `phil_conversations`. That is why an
 * organization can use the product every day, run programs, submit grants, hire
 * and lose staff, and accumulate NO memory: it never talked to Phil. Confirmed
 * by object on 2026-08-17, `philMemoryConsolidation.ts` queries
 * `phil_conversations` at lines 199 and 337 and nothing else.
 *
 * `audit.outbox_events` is the record of what the organization actually DID.
 * This module renders those rows as dated narrative lines so the same distiller
 * that reads a transcript can read the org's work, and it carries the event ids
 * back out so every fact produced can cite the events it came from.
 *
 * PURE ON PURPOSE. No client, no fetch, no Deno APIs. The I/O seam lives in the
 * consolidation job; keeping the rendering and the citation bookkeeping here
 * makes both unit-testable without a database, which is the same split used by
 * `flattenConversationMessages`.
 *
 * WHAT IT DOES NOT DO. It renders only the fields the Trail's own payload
 * allowlist already deemed safe to surface, and it never emits an email, a
 * payment identifier, or a donor name even if a future payload carries one.
 * A distiller prompt is model input, and model input reaches a provider.
 */

export interface TrailEventRow {
  id: string;
  occurred_at: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: Record<string, unknown> | null;
  actor_kind: string | null;
}

export interface TrailNarrative {
  /** Dated lines, newest first, for the distiller prompt. */
  text: string;
  /** The outbox ids these lines came from, for source_refs. */
  eventIds: string[];
  /** How many events were rendered, after caps. */
  rendered: number;
}

/**
 * Payload keys allowed into a PROMPT, per event type.
 *
 * Deliberately narrower than the feed's display allowlist. The feed renders to
 * a member of the org who is already entitled to the data; a prompt travels to
 * a model provider. So names of people and donors are excluded here even where
 * the feed shows them: a distilled fact should say "a team member's role
 * changed", not who, unless the org's own memory policy says otherwise.
 */
const PROMPT_KEYS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'program.created': ['name', 'status', 'category', 'budget'],
  'program.updated': ['name', 'status', 'changed_fields', 'budget', 'beneficiaries_served'],
  'program.status_changed': ['name', 'old_status', 'new_status'],
  'grant_application.created': ['status', 'amount_requested'],
  'grant_application.submitted': ['status', 'amount_requested', 'submitted_date'],
  'grant_application.decided': ['status', 'amount_requested', 'amount_awarded', 'decision_date'],
  'team.member_joined': ['role'],
  'team.role_changed': ['role', 'old_role'],
  'team.status_changed': ['status', 'old_status'],
  'team.member_removed': [],
  'mission.revised': ['section', 'operation'],
  'campaign.created': ['name', 'status', 'goal'],
  'campaign.status_changed': ['name', 'old_status', 'new_status'],
  'file.uploaded': ['title', 'mime_type'],
  'file.deleted': ['title'],
  'donation.created': ['amount', 'currency'],
  'donation.refunded': ['amount'],
});

/** Human phrasing per event type. Subjectless where the subject is a person. */
const PHRASING: Readonly<Record<string, string>> = Object.freeze({
  'program.created': 'a program was created',
  'program.updated': 'a program was edited',
  'program.status_changed': 'a program changed status',
  'grant_application.created': 'a grant application was started',
  'grant_application.submitted': 'a grant application was submitted',
  'grant_application.decided': 'a grant application was decided',
  'team.member_joined': 'a team member joined',
  'team.role_changed': "a team member's role changed",
  'team.status_changed': "a team member's status changed",
  'team.member_removed': 'a team member left',
  'mission.revised': 'the mission ledger was revised',
  'campaign.created': 'a campaign was created',
  'campaign.status_changed': 'a campaign changed status',
  'file.uploaded': 'a document was added',
  'file.deleted': 'a document was removed',
  'donation.created': 'a gift was recorded',
  'donation.refunded': 'a gift was refunded',
});

function renderValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.length > 120 ? `${value.slice(0, 117)}...` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const parts = value.filter((v) => typeof v === 'string' || typeof v === 'number');
    return parts.length ? parts.slice(0, 8).join(', ') : null;
  }
  return null;
}

/** Render one event. Returns null when the type is unknown to this build. */
export function renderTrailEvent(row: TrailEventRow): string | null {
  const phrase = PHRASING[row.event_type];
  const keys = PROMPT_KEYS[row.event_type];
  // Unknown types are SKIPPED rather than guessed. A future migration can emit
  // anything, and inventing a sentence for it would put an unreviewed shape
  // into a prompt.
  if (!phrase || !keys) return null;

  const date = row.occurred_at.slice(0, 10);
  const details: string[] = [];
  const payload = row.payload ?? {};
  for (const key of keys) {
    const rendered = renderValue((payload as Record<string, unknown>)[key]);
    if (rendered !== null && rendered !== '') details.push(`${key}: ${rendered}`);
  }
  const by = row.actor_kind && row.actor_kind !== 'human' ? ` (by ${row.actor_kind})` : '';
  return details.length > 0
    ? `${date}: ${phrase}${by} (${details.join('; ')})`
    : `${date}: ${phrase}${by}`;
}

export interface BuildTrailNarrativeOptions {
  maxEvents?: number;
  maxChars?: number;
}

/**
 * Render a window of Trail events into a prompt block plus its citation set.
 *
 * Caps are applied by CHARACTER budget as well as count, because a single
 * `program.updated` with a long changed_fields list costs far more than a
 * `team.member_joined`. Events beyond the budget are dropped from BOTH the text
 * and the id list, so a fact can never cite an event the distiller never saw.
 */
export function buildTrailNarrative(
  rows: TrailEventRow[],
  options: BuildTrailNarrativeOptions = {},
): TrailNarrative {
  const maxEvents = options.maxEvents ?? 120;
  const maxChars = options.maxChars ?? 6000;
  const lines: string[] = [];
  const eventIds: string[] = [];
  let used = 0;

  for (const row of rows) {
    if (lines.length >= maxEvents) break;
    const line = renderTrailEvent(row);
    if (!line) continue;
    if (used + line.length + 1 > maxChars) break;
    lines.push(line);
    eventIds.push(row.id);
    used += line.length + 1;
  }

  return { text: lines.join('\n'), eventIds, rendered: lines.length };
}

/**
 * The prompt block. Kept separate from the conversation transcript so the
 * distiller can tell the two apart: one is what the org DID, the other is what
 * someone SAID about it, and they carry different evidential weight.
 */
export function trailPromptSection(narrative: TrailNarrative): string {
  if (narrative.rendered === 0) return '';
  return [
    'WHAT THE ORGANIZATION DID in this window (system record, not conversation).',
    'These are observed events, so facts drawn from them are DERIVED rather than inferred.',
    '',
    narrative.text,
  ].join('\n');
}
