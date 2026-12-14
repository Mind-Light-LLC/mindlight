/**
 * Types and pure helpers for grant allocations (`public.grant_allocations`).
 *
 * Why this file exists at all: the table has been live since the finance spine
 * landed, Phil's `grant_spend` skill anchors every dollar it states to one of
 * these rows under strict cite-or-strip, and `restrictedAttributionGuard` reasons
 * about them when coding an expense. Verified against prod 2026-09-02: the table
 * holds ZERO rows and every reference to it in the repo is a READ. Nothing could
 * create one. That is why Phil abstains on grant-spend questions: it is behaving
 * correctly against an empty table with no writer.
 *
 * The IO half lives in `grantAllocations.ts`. Everything here is pure so the
 * lifecycle rules are testable without a database.
 */

/** An allocation of grant funding to one program, for one time window. */
export interface GrantAllocation {
  id: string;
  nonprofit_id: string;
  grant_id: string;
  program_id: string;
  site_id: string | null;
  service_ref: string | null;
  allocated_amount: number;
  /** ISO date (yyyy-mm-dd), or null when the allocation is not time-bound. */
  time_window_start: string | null;
  time_window_end: string | null;
  cost_category: string | null;
  cost_categories: string[] | null;
  restriction_basis: string | null;
  currency: string | null;
  currency_evidence: Record<string, unknown> | null;
  status: string;
  approved_by: string | null;
  approved_at: string | null;
  evidence: unknown;
  provenance: unknown;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Allocation lifecycle. The table carries no CHECK constraint on `status`
 * (verified live 2026-09-02), so these values are enforced here and in the IO
 * layer rather than by the database. `proposed` is the column default, which is
 * what tells us the propose-then-approve shape was the original intent.
 */
export type AllocationStatus = 'proposed' | 'approved' | 'retired';

export const ALLOCATION_STATUSES: readonly AllocationStatus[] = [
  'proposed',
  'approved',
  'retired',
] as const;

export function isAllocationStatus(value: unknown): value is AllocationStatus {
  return typeof value === 'string' && (ALLOCATION_STATUSES as readonly string[]).includes(value);
}

/** Input for proposing an allocation. Status, actor, and provenance are set internally. */
export interface ProposeAllocationInput {
  nonprofit_id: string;
  grant_id: string;
  program_id: string;
  allocated_amount: number;
  time_window_start?: string | null;
  time_window_end?: string | null;
  cost_category?: string | null;
  cost_categories?: string[] | null;
  restriction_basis?: string | null;
  site_id?: string | null;
  service_ref?: string | null;
}

/** Fields editable while an allocation is still `proposed`. */
export interface UpdateAllocationPatch {
  allocated_amount?: number;
  program_id?: string;
  time_window_start?: string | null;
  time_window_end?: string | null;
  cost_category?: string | null;
  cost_categories?: string[] | null;
  restriction_basis?: string | null;
  site_id?: string | null;
  service_ref?: string | null;
}

/** Input for recording verified denomination evidence on an allocation. */
export interface SetAllocationCurrencyInput {
  nonprofitId: string;
  allocationId: string;
  currency?: string;
  evidenceReference: string;
  expectedUpdatedAt: string;
}

/** Optional denomination stamp chained immediately after approving an allocation. */
export interface ApproveAllocationOptions {
  nonprofitId?: string;
  currency?: string;
  evidenceReference?: string;
}

/**
 * Validate a proposed allocation before it reaches the database. Returns the
 * problem to show the user, or null when the allocation is sound.
 *
 * The table has neither CHECK constraints nor foreign keys (verified live
 * 2026-09-02), so an invalid row would be accepted silently and then cited by
 * Phil as real funding. That is the failure this function exists to prevent.
 *
 * Returns a nullable string rather than a tagged union on purpose: this project
 * compiles with `strict: false`, so `strictNullChecks` is off and narrowing a
 * `{ ok: true } | { ok: false; message }` union by its discriminant does not
 * hold. A shape that needs no narrowing cannot rot that way.
 */
export function validateProposedAllocation(input: ProposeAllocationInput): string | null {
  if (!input.nonprofit_id?.trim()) return 'An allocation needs an organization.';
  if (!input.grant_id?.trim()) return 'An allocation needs a grant.';
  if (!input.program_id?.trim()) {
    return 'An allocation needs a program. That link is what makes grant spending traceable.';
  }
  if (!Number.isFinite(input.allocated_amount)) {
    return 'The allocated amount must be a number.';
  }
  if (input.allocated_amount <= 0) {
    return 'The allocated amount must be greater than zero.';
  }
  const start = input.time_window_start ?? null;
  const end = input.time_window_end ?? null;
  if (start && end && end < start) {
    return 'The allocation period ends before it starts.';
  }
  return null;
}

/**
 * Guard the over-allocation case: the committed total across a grant's
 * allocations may not exceed what the grant actually awarded. Returns a warning
 * rather than an error when the award amount is unknown, because refusing to
 * record real work over a missing number is the wrong trade.
 */
export interface OverAllocation {
  ok: boolean;
  /** Empty string when `ok`. Flat rather than tagged, for the reason above. */
  message: string;
  /** Award unknown, so no ceiling could be checked. */
  unknownAward: boolean;
  /**
   * What is left after this allocation when `ok`, or what is left before it when
   * refused. Null only when the award amount is unknown.
   */
  remaining: number | null;
}

export function checkOverAllocation(
  awardedAmount: number | null | undefined,
  existingCommitted: number,
  incoming: number,
): OverAllocation {
  if (awardedAmount == null || !Number.isFinite(awardedAmount)) {
    return { ok: true, message: '', unknownAward: true, remaining: null };
  }
  const remaining = awardedAmount - existingCommitted;
  if (incoming > remaining) {
    return {
      ok: false,
      unknownAward: false,
      remaining,
      message: `This grant has ${formatAmount(remaining)} left to allocate, and this allocation is ${formatAmount(incoming)}.`,
    };
  }
  return { ok: true, message: '', unknownAward: false, remaining: remaining - incoming };
}

/** Whole-dollar display used only inside guard messages. */
function formatAmount(value: number): string {
  const rounded = Math.round(value);
  return `$${rounded.toLocaleString('en-US')}`;
}

export interface AllocationTotals {
  /** Sum of `approved` allocations. The only total safe to call committed funding. */
  approved: number;
  /** Sum of `proposed` allocations. Real intent, not yet committed. */
  proposed: number;
  approvedCount: number;
  proposedCount: number;
}

/**
 * Split allocation totals by lifecycle state. Proposed and approved are kept
 * apart deliberately: a proposed allocation is someone's intent, and reporting
 * it as committed funding is the same class of error as calling a signature an
 * outcome. Callers that need one number must choose `approved`.
 */
export function summarizeAllocations(rows: readonly GrantAllocation[]): AllocationTotals {
  let approved = 0;
  let proposed = 0;
  let approvedCount = 0;
  let proposedCount = 0;
  for (const row of rows) {
    const amount = Number.isFinite(row.allocated_amount) ? row.allocated_amount : 0;
    if (row.status === 'approved') {
      approved += amount;
      approvedCount += 1;
    } else if (row.status === 'proposed') {
      proposed += amount;
      proposedCount += 1;
    }
  }
  return { approved, proposed, approvedCount, proposedCount };
}
