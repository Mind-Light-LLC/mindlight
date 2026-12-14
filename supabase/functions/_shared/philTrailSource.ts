/**
 * The Trail as a third source for the Knowledge Hub audit feed.
 *
 * `audit.outbox_events` is the episodic layer `MEMORY_ARCHITECTURE.md` calls the
 * Trail. This module turns those rows into `OrgActivityRow`s for
 * `philOrgActivityFeed.ts`, and it exists as a separate file for one reason
 * beyond tidiness: the payload projection below is a security boundary and
 * should be readable on its own.
 *
 * THE HARD REQUIREMENT THIS FILE INHERITS
 *
 * `philOrgActivityFeed.ts` guarantees that list rows never carry `payload`,
 * `metadata`, `trace`, `draft_action` or `route_snapshot`, and that
 * `projectWorkItemOutput` is an ALLOWLIST rather than a redaction. Every Trail
 * event, however, carries its meaning INSIDE `payload`, so the naive wiring
 * would hand the whole object to the client and break that guarantee on the
 * first row.
 *
 * That is not hypothetical. Live payloads already contain:
 *   donation.created   donor_email, donor_name, stripe_payment_intent_id,
 *                      stripe_charge_id, subject_donor_id
 *   team.*             subject_profile_id
 *   file.uploaded      storage_bucket
 *
 * A pass-through would put donor PII and payment identifiers into a feed any
 * member with viewer access can read.
 *
 * So the projection here is an ALLOWLIST KEYED BY EVENT TYPE. A key that is not
 * named for that event type never leaves this function, and an event type that
 * is not in the table at all surfaces with NO payload fields rather than all of
 * them. New event types are therefore closed by default: a future migration can
 * emit anything and the worst case is a row that reads thinly, never a leak.
 */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/**
 * Per event type, the payload keys allowed to cross the wire.
 *
 * The rule applied when building this: identifiers that let the UI LINK to
 * something the viewer can already open, plus non-sensitive descriptive fields.
 * Never contact details, never payment identifiers, never anything naming a
 * person who is not already visible in the workspace.
 *
 * `subject_*` keys are deliberately included where they name a WORKSPACE
 * member, because the Trail's whole purpose is to say who a change was about,
 * and a team member is already visible on the Team tab. `subject_donor_id` is
 * NOT included: donors are a different privacy class.
 */
const PAYLOAD_ALLOWLIST: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'program.created': ['program_id', 'name', 'status', 'category'],
  'program.updated': ['program_id', 'name', 'status', 'changed_fields'],
  'program.status_changed': ['program_id', 'name', 'old_status', 'new_status'],

  'grant_application.created': ['application_id', 'status', 'grant_opportunity_id', 'program_id'],
  'grant_application.submitted': ['application_id', 'status', 'submitted_date', 'program_id'],
  'grant_application.decided': ['application_id', 'status', 'decision_date', 'program_id'],

  'team.member_joined': ['team_member_id', 'subject_profile_id', 'subject_name', 'role'],
  'team.role_changed': ['team_member_id', 'subject_profile_id', 'subject_name', 'role', 'old_role'],
  'team.status_changed': [
    'team_member_id',
    'subject_profile_id',
    'subject_name',
    'status',
    'old_status',
  ],
  'team.member_removed': ['team_member_id', 'subject_profile_id', 'subject_name'],

  'mission.revised': ['revision_id', 'section', 'operation'],

  'campaign.created': ['campaign_id', 'name', 'status'],
  'campaign.status_changed': ['campaign_id', 'name', 'old_status', 'new_status'],

  // Title only. storage_bucket, storage_path and public_url are all withheld:
  // a location is not needed to say a file arrived, and public_url can outlive
  // the access control that produced it.
  'file.uploaded': ['file_id', 'title', 'mime_type'],
  'file.deleted': ['file_id', 'title'],

  // Amounts are workspace finance data and stay. donor_email, donor_name,
  // subject_donor_id, stripe_payment_intent_id and stripe_charge_id do not.
  'donation.created': ['amount', 'currency', 'status', 'campaign_id'],
  'donation.refunded': ['amount', 'old_status', 'new_status'],
  'donation.disputed': ['amount', 'old_status', 'new_status'],
  'donation.payment_failed': ['amount', 'old_status', 'new_status'],

  'phil_work_item.executed': ['capability_key', 'title', 'status'],
  'nonprofit.claimed': ['organization_name'],
});

/**
 * Project one payload down to its allowlisted keys.
 *
 * Closed by default: an unknown event type yields `{}`, never the input.
 */
export function projectTrailPayload(eventType: string, payload: unknown): Record<string, Json> {
  const allowed = PAYLOAD_ALLOWLIST[eventType];
  if (!allowed || !payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const source = payload as Record<string, Json>;
  const out: Record<string, Json> = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(source, key)) out[key] = source[key];
  }
  return out;
}

/** Every key this module will ever emit, for the test that guards the boundary. */
export function allowlistedKeys(eventType: string): readonly string[] {
  return PAYLOAD_ALLOWLIST[eventType] ?? [];
}

export interface TrailRowRaw {
  id: string;
  occurred_at: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: Json;
  created_by: string | null;
  actor_kind: string | null;
}

export const TRAIL_SELECT =
  'id, occurred_at, event_type, aggregate_type, aggregate_id, payload, created_by, actor_kind';

export interface TrailMappedRow {
  id: string;
  source: 'trail';
  occurredAt: string;
  actionName: string;
  targetType: string | null;
  targetId: string | null;
  status: string | null;
  capabilityKey: string | null;
  actorKind: string | null;
  /** Allowlisted payload subset. Never the raw payload. */
  details: Record<string, Json>;
}

/**
 * Map a raw outbox row to the feed's shape. `actor` is attached by the caller,
 * which owns the team-member lookup, exactly as the audit and governance
 * sources do.
 */
export function mapTrailRow(raw: TrailRowRaw): TrailMappedRow {
  const details = projectTrailPayload(raw.event_type, raw.payload);
  return {
    id: raw.id,
    source: 'trail',
    occurredAt: raw.occurred_at,
    actionName: raw.event_type,
    targetType: raw.aggregate_type,
    targetId: raw.aggregate_id,
    // The Trail records what happened, not an approval state. Status stays null
    // so the UI does not render a pending/approved chip that means nothing here.
    status: null,
    capabilityKey: typeof details.capability_key === 'string' ? details.capability_key : null,
    actorKind: raw.actor_kind,
    details,
  };
}

/** The actor id a Trail row should be attributed to, for the team lookup. */
export function trailActorId(raw: TrailRowRaw): string | null {
  return raw.created_by;
}
