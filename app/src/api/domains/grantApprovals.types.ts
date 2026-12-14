/**
 * The typed approval-event contract plus a tolerant normalizer.
 *
 * An approval event is one append-only row recording who signed off on a grant
 * application, in which reviewer role (grants_lead, program, finance, or
 * executive), with what decision (approved, changes_requested, or rejected), an
 * optional plain-language note, and the signing profile id (actor_id). Rows live
 * in the loosely-typed table `grant_approval_events`; the current per-role state
 * and overall readiness are derived from the event log in the feature reducer, not
 * here.
 *
 * `readApprovalEvent` mirrors `readEligibilityDecision`: it never throws, tolerates
 * shape drift from an older or future writer, coerces an unknown `reviewer_role` to
 * the honest `grants_lead` default and an unknown `decision` to the non-advancing
 * `changes_requested` default, coerces a null note to '', and drops a row that is
 * not an object or is missing `reviewer_role` or `actor_id`. No `any`, no em dashes.
 */

/** Reviewer role. An unknown value coerces to `grants_lead`. */
export type ReviewerRole = 'grants_lead' | 'program' | 'finance' | 'executive';

/** Approval decision. An unknown value coerces to the non-advancing `changes_requested`. */
export type ApprovalDecision = 'approved' | 'changes_requested' | 'rejected';

const REVIEWER_ROLE_VALUES: ReadonlySet<string> = new Set<ReviewerRole>([
  'grants_lead',
  'program',
  'finance',
  'executive',
]);

const DECISION_VALUES: ReadonlySet<string> = new Set<ApprovalDecision>([
  'approved',
  'changes_requested',
  'rejected',
]);

/** One normalized approval-event row (read shape). */
export interface ApprovalEvent {
  id: string;
  applicationId: string;
  /** Unknown value coerced to 'grants_lead'. */
  reviewerRole: ReviewerRole;
  /** Unknown value coerced to the non-advancing 'changes_requested'. */
  decision: ApprovalDecision;
  /** '' when the stored note was null. */
  note: string;
  actorId: string;
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the sign-off path. `id`, `created_at`, `updated_at` are
 * DB-defaulted and `tenant_id` is a generated column, so none is supplied here.
 * Keys are the on-disk snake_case column names.
 */
export interface ApprovalEventInsert {
  application_id: string;
  nonprofit_id: string;
  reviewer_role: ReviewerRole;
  decision: ApprovalDecision;
  note?: string | null;
  actor_id: string;
  order_index?: number;
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** String field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Coerce a value to a known reviewer role, defaulting to the honest 'grants_lead'. */
function readReviewerRole(value: unknown): ReviewerRole {
  return typeof value === 'string' && REVIEWER_ROLE_VALUES.has(value)
    ? (value as ReviewerRole)
    : 'grants_lead';
}

/** Coerce a value to a known decision, defaulting to the non-advancing 'changes_requested'. */
function readDecision(value: unknown): ApprovalDecision {
  return typeof value === 'string' && DECISION_VALUES.has(value)
    ? (value as ApprovalDecision)
    : 'changes_requested';
}

/**
 * Tolerant reader for one `grant_approval_events` row. Returns null (dropped by the
 * caller) when the entry is not an object, or is missing a `reviewer_role` or an
 * `actor_id`, so shape drift never surfaces a misfiled or ownerless row. Never
 * throws.
 */
export function readApprovalEvent(value: unknown): ApprovalEvent | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const rawRole = value.reviewer_role ?? value.reviewerRole;
  if (typeof rawRole !== 'string' || rawRole.trim().length === 0) return null;

  const actorId = readString(value.actor_id ?? value.actorId).trim();
  if (actorId.length === 0) return null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId: readString(value.application_id ?? value.applicationId),
    reviewerRole: readReviewerRole(rawRole),
    decision: readDecision(value.decision),
    note: readString(value.note).trim(),
    actorId,
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readApprovalEvents(value: unknown): ApprovalEvent[] {
  if (!Array.isArray(value)) return [];
  const rows: ApprovalEvent[] = [];
  for (const entry of value) {
    const row = readApprovalEvent(entry);
    if (row) rows.push(row);
  }
  return rows;
}
