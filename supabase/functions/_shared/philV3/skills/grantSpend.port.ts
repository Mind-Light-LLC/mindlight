/**
 * Phil grant_spend DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns the skill's reads so the skill body stays pure
 * cite-or-strip + render (mirrors donorBrief.port.ts). The skill only ever sees the
 * `GrantSpendPort` interface; tests inject a fake (no live DB), and the deployable
 * entrypoint injects `createGrantSpendPort(serviceRoleClient)` from
 * `phil/lib/grantSpendPort.ts`.
 *
 * One read, READ ONLY: the org's `grant_allocations` rows joined to
 * `nonprofit_grants` (funder / title) with the spend-to-date rolled from
 * `financial_transactions.allocation_id`, org-scoped by an explicit `nonprofit_id`
 * filter (RED-tier: a missing filter leaks another org's restricted funds). The port
 * never leaks a raw DB error: it throws a typed `GrantSpendPortError` with a fixed
 * message; the skill catches it and abstains. DB row types are hand-mirrored Edge
 * types, not imported from `src/`. No cross-runtime import. No `any`. No em dashes.
 */

/**
 * One allocation-spend row: a `grant_allocations` row with its funder / title and the
 * spend-to-date rolled from the transactions keyed to it. Every dollar figure here
 * anchors to the `allocationId` (a `grant_allocations` row), which is what makes the
 * skill's cite-or-strip provable.
 */
export interface AllocationSpendRow {
  /** grant_allocations.id, the row every figure on this line cites. */
  allocationId: string;
  /** grant_allocations.grant_id (the parent grant). */
  grantId: string;
  /** grant_allocations.program_id, or null. */
  programId: string | null;
  /** nonprofit_grants.funder_name, or null when the grant row is absent. */
  funderName: string | null;
  /** nonprofit_grants.title / grant_name, or null. */
  grantTitle: string | null;
  /** nonprofit_grants.amount_requested (the parent grant award amount), or null. */
  grantAwardAmount?: number | null;
  /** grant_allocations.allocated_amount (the committed amount). */
  allocatedAmount: number;
  /** Sum of the absolute expense amounts of transactions keyed to this allocation. */
  spentAmount: number;
  /** grant_allocations.status. Only a committed status may be cited as funding. */
  status: string;
  /** True when >= 1 transaction was keyed to this allocation (the spend figure is traced). */
  hasTracedSpend: boolean;
}

/** Arguments to the allocation-spend read. */
/**
 * The `grant_allocations.status` values that count as committed funding.
 *
 * An allocation is created as `proposed` (the column default) and becomes
 * `approved` when a person commits that funding to a program. Only `approved`
 * belongs in a grant-spend answer: citing a proposed allocation would report
 * somebody's intent as funding, which is the same class of error as calling a
 * signature an outcome. `retired` allocations are excluded for the opposite
 * reason, the commitment was withdrawn.
 *
 * This lives in the contract rather than in either caller because it is enforced
 * twice on purpose: the DB query filters on it (so the row cap cannot be consumed
 * by proposed rows, silently dropping approved ones), and `rollUpAllocations`
 * filters again (so a row arriving from any other port is still excluded).
 */
export const COMMITTED_ALLOCATION_STATUSES: readonly string[] = ['approved'];

/** Whether an allocation status counts as committed funding that may be cited. */
export function isCommittedAllocation(status: unknown): boolean {
  return typeof status === 'string' && COMMITTED_ALLOCATION_STATUSES.includes(status);
}

export interface LoadAllocationSpendArgs {
  nonprofitId: string;
}

/** The injectable port. The skill depends only on this interface. */
export interface GrantSpendPort {
  /**
   * Load the org's grant allocations with funder / title and spend-to-date, org-scoped
   * by `nonprofit_id`. Empty-safe: no allocations yields `[]` (the skill abstains
   * rather than emit an untraced total).
   */
  loadAllocationSpend(args: LoadAllocationSpendArgs): Promise<AllocationSpendRow[]>;
}

/** Read a finite number from an unknown value, defaulting to 0 (never throws). */
export function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Read a nullable string field (null when absent / empty / non-string). */
export function toNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw DB
 * error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class GrantSpendPortError extends Error {
  constructor() {
    super('grant_spend read failed');
    this.name = 'GrantSpendPortError';
  }
}
