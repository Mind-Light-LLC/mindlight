import { api } from '../../client';
import {
  type ApproveAllocationOptions,
  type GrantAllocation,
  type ProposeAllocationInput,
  type SetAllocationCurrencyInput,
  type UpdateAllocationPatch,
  checkOverAllocation,
  summarizeAllocations,
  validateProposedAllocation,
} from './grantAllocations.types';

/**
 * Write path for `public.grant_allocations`, the link from a grant to the
 * program its funding pays for.
 *
 * Reachability, proven against the live database 2026-09-02 before this file was
 * written (`npm run rls:truth -- public.grant_allocations`):
 *   - Row security is ENABLED. Five policies, no `FOR ALL` on a browser role.
 *   - SELECT/INSERT/UPDATE/DELETE for `authenticated` and `anon` are each gated on
 *     `_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin()`.
 *   - `anon` appears in those policy role lists, so the composition rule applies:
 *     `is_member_of_tenant` delegates to `_internal.current_tenant_ids()`, which
 *     keys on `auth.uid()`. For an anonymous session that is NULL, the membership
 *     query matches no row, and the predicate is false. Anon is shut in practice.
 *   - `service_role` holds its own FOR ALL policy. This module never uses it.
 *
 * So every operation here runs as the signed-in user and the table's own policies
 * are the authority. There is no service-role path in this file.
 *
 * The table carries NO CHECK constraints and NO foreign keys (verified live the
 * same day), which means the database will accept a zero-amount allocation
 * pointing at a program that does not exist. `grantAllocations.types.ts` holds the
 * validation that stands in for the constraints the table lacks.
 */

const TABLE = 'grant_allocations';

/**
 * Row bound on every list read. An unbounded PostgREST select asks for the whole
 * table and the @api contract does not throw, so a caller that skips error
 * destructuring renders an empty list instead of failing. An org with more than
 * this many allocations on one grant is a data problem, not a paging problem.
 */
const LIST_MAX = 500;

const ALLOCATION_COLUMNS =
  'id, nonprofit_id, grant_id, program_id, site_id, service_ref, allocated_amount, ' +
  'time_window_start, time_window_end, cost_category, cost_categories, restriction_basis, ' +
  'currency, currency_evidence, status, approved_by, approved_at, evidence, provenance, ' +
  'created_by, created_at, updated_at';

type ErrorShape = { message: string } | null;

export interface GrantAllocationsResult {
  data: GrantAllocation[];
  error: ErrorShape;
}
export interface GrantAllocationResult {
  data: GrantAllocation | null;
  error: ErrorShape;
}
export interface GrantAllocationDeleteResult {
  error: ErrorShape;
}

/**
 * Structurally-typed view of the query builder. Localized casts only, no `any`.
 * The generated `Database` type does carry `grant_allocations`, but threading it
 * through the shared client here would pull the whole generated union into this
 * module for no behavioral gain; the column list above is the contract.
 */
interface AllocSelect {
  eq(column: string, value: string): AllocSelect;
  order(column: string, options: { ascending: boolean }): AllocSelect;
  limit(count: number): AllocSelect & PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface AllocSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface AllocInsert {
  select(columns: string): AllocSingle;
}
interface AllocUpdate {
  eq(column: string, value: string): { select(columns: string): AllocSingle };
}
interface AllocDelete {
  eq(column: string, value: string): PromiseLike<{ error: ErrorShape }>;
}
interface AllocTable {
  select(columns: string): AllocSelect;
  insert(values: Record<string, unknown>): AllocInsert;
  update(values: Record<string, unknown>): AllocUpdate;
  delete(): AllocDelete;
}
interface AllocClient {
  from(table: string): AllocTable;
}

function client(): AllocClient {
  return api.supabase as unknown as AllocClient;
}

function asRows(data: unknown): GrantAllocation[] {
  return Array.isArray(data) ? (data as GrantAllocation[]) : [];
}

function asRow(data: unknown): GrantAllocation | null {
  return data && typeof data === 'object' ? (data as GrantAllocation) : null;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/** Every allocation on one grant, newest first. Empty when signed out. */
export async function listAllocationsForGrant(grantId: string): Promise<GrantAllocationsResult> {
  const userId = await currentUserId();
  if (!userId || !grantId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(ALLOCATION_COLUMNS)
    .eq('grant_id', grantId)
    .order('created_at', { ascending: false })
    .limit(LIST_MAX);
  return { data: asRows(res.data), error: res.error };
}

/** Every allocation for one org, across grants. Feeds the program spend rollup. */
export async function listAllocationsForNonprofit(
  nonprofitId: string,
): Promise<GrantAllocationsResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(ALLOCATION_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false })
    .limit(LIST_MAX);
  return { data: asRows(res.data), error: res.error };
}

/** Every allocation pointing at one program, across grants. */
export async function listAllocationsForProgram(
  programId: string,
): Promise<GrantAllocationsResult> {
  const userId = await currentUserId();
  if (!userId || !programId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(ALLOCATION_COLUMNS)
    .eq('program_id', programId)
    .order('created_at', { ascending: false })
    .limit(LIST_MAX);
  return { data: asRows(res.data), error: res.error };
}

/**
 * Propose an allocation. It lands as `status: 'proposed'`, never `approved` ,
 * so committing grant funding to a program stays a deliberate second action by a
 * person. `provenance` records who created it and how, because Phil cites these
 * rows and a cited figure has to be able to say where it came from.
 *
 * `awardedAmount` is optional and used only for the over-allocation guard. Pass
 * it when the caller already holds the grant; omit it rather than guessing, and
 * the guard reports the award as unknown instead of inventing a ceiling.
 */
export async function proposeAllocation(
  input: ProposeAllocationInput,
  awardedAmount?: number | null,
): Promise<GrantAllocationResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };

  const problem = validateProposedAllocation(input);
  if (problem) return { data: null, error: { message: problem } };

  if (awardedAmount !== undefined) {
    const existing = await listAllocationsForGrant(input.grant_id);
    if (existing.error) return { data: null, error: existing.error };
    const committed = summarizeAllocations(existing.data).approved;
    const guard = checkOverAllocation(awardedAmount, committed, input.allocated_amount);
    if (!guard.ok) return { data: null, error: { message: guard.message } };
  }

  const res = await client()
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      grant_id: input.grant_id,
      program_id: input.program_id,
      allocated_amount: input.allocated_amount,
      time_window_start: input.time_window_start ?? null,
      time_window_end: input.time_window_end ?? null,
      cost_category: input.cost_category ?? null,
      cost_categories: input.cost_categories ?? null,
      restriction_basis: input.restriction_basis ?? null,
      site_id: input.site_id ?? null,
      service_ref: input.service_ref ?? null,
      status: 'proposed',
      created_by: userId,
      provenance: { source: 'human', surface: 'grant_workspace', actor: userId },
    })
    .select(ALLOCATION_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Stamp server-verified denomination evidence on a grant allocation (`set_finance_allocation_currency`). */
export async function setAllocationCurrency(
  params: SetAllocationCurrencyInput,
): Promise<GrantAllocationResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const nonprofitId = params.nonprofitId?.trim();
  const allocationId = params.allocationId?.trim();
  const currency = (params.currency ?? 'USD').trim().toUpperCase();
  const evidenceReference = params.evidenceReference?.trim();
  const expectedUpdatedAt = params.expectedUpdatedAt?.trim();
  if (!nonprofitId || !allocationId || !evidenceReference || !expectedUpdatedAt) {
    return {
      data: null,
      error: {
        message: 'Organization, allocation, evidence reference, and timestamp are required.',
      },
    };
  }
  const res = await api.rpc('set_finance_allocation_currency', {
    p_nonprofit_id: nonprofitId,
    p_allocation_id: allocationId,
    p_currency: currency,
    p_evidence_reference: evidenceReference,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (res.error) {
    const msg =
      (res.error as { message?: string } | null)?.message ||
      'Could not record allocation currency.';
    return { data: null, error: { message: msg } };
  }
  const row = asRow(res.data);
  if (!row || (res.data as Record<string, unknown> | null)?.currency_evidence_current === false) {
    return {
      data: null,
      error: { message: 'Allocation currency evidence could not be verified as current.' },
    };
  }
  return { data: row, error: null };
}

/**
 * Approve a proposed allocation: stamps who approved it and when, and optionally
 * chains `set_finance_allocation_currency` right after so `scope_hash` covers the
 * approved state required by `record_finance_expense`.
 */
export async function approveAllocation(
  id: string,
  opts?: ApproveAllocationOptions,
): Promise<GrantAllocationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .update({
      status: 'approved',
      approved_by: userId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(ALLOCATION_COLUMNS)
    .single();
  const saved = asRow(res.data);
  if (res.error || !saved) return { data: saved, error: res.error };
  const nonprofitId = opts?.nonprofitId?.trim();
  if (!nonprofitId) return { data: saved, error: null };
  return setAllocationCurrency({
    nonprofitId,
    allocationId: saved.id,
    currency: opts?.currency ?? 'USD',
    evidenceReference: opts?.evidenceReference ?? 'Approved grant allocation in workspace',
    expectedUpdatedAt: saved.updated_at,
  });
}

/**
 * Retire an allocation instead of deleting it. An approved allocation may have
 * been cited in a funder report already, so the row has to survive; `retired`
 * takes it out of the committed total without erasing what was once claimed.
 */
export async function retireAllocation(id: string): Promise<GrantAllocationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .update({ status: 'retired' })
    .eq('id', id)
    .select(ALLOCATION_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Edit a proposed allocation. Callers must not use this to change an approved row. */
export async function updateAllocation(
  id: string,
  patch: UpdateAllocationPatch,
): Promise<GrantAllocationResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const values: Record<string, unknown> = {};
  if (patch.allocated_amount !== undefined) values.allocated_amount = patch.allocated_amount;
  if (patch.program_id !== undefined) values.program_id = patch.program_id;
  if (patch.time_window_start !== undefined) values.time_window_start = patch.time_window_start;
  if (patch.time_window_end !== undefined) values.time_window_end = patch.time_window_end;
  if (patch.cost_category !== undefined) values.cost_category = patch.cost_category;
  if (patch.cost_categories !== undefined) values.cost_categories = patch.cost_categories;
  if (patch.restriction_basis !== undefined) values.restriction_basis = patch.restriction_basis;
  if (patch.site_id !== undefined) values.site_id = patch.site_id;
  if (patch.service_ref !== undefined) values.service_ref = patch.service_ref;
  if (Object.keys(values).length === 0) {
    return { data: null, error: { message: 'Nothing to update.' } };
  }
  const res = await client()
    .from(TABLE)
    .update(values)
    .eq('id', id)
    .select(ALLOCATION_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Hard-delete one allocation. Only for a proposal that was never approved. */
export async function removeAllocation(id: string): Promise<GrantAllocationDeleteResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(TABLE).delete().eq('id', id);
  return { error: res.error };
}

export const grantAllocationsApi = {
  listForGrant: listAllocationsForGrant,
  listForNonprofit: listAllocationsForNonprofit,
  listForProgram: listAllocationsForProgram,
  propose: proposeAllocation,
  approve: approveAllocation,
  setCurrency: setAllocationCurrency,
  retire: retireAllocation,
  update: updateAllocation,
  remove: removeAllocation,
};
