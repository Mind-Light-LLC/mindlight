/**
 * Finance ledger READS Phil was blind to: funds, budgets, grant allocations.
 *
 * Readers before writers (the Phil trust list, 2026-09-14). Every one of these
 * tables already had a WRITE on Phil's surface or in the product (allocations
 * through `propose_grant_allocation`, funds and budgets through the Finance
 * workspace), and none had a read verb, so the model could stage a proposal
 * against a row it could not see and could answer "how much is restricted"
 * only by summing recent gifts (the honest-answer eval's HA-43: $3,725 from 17
 * gifts presented as the restricted split while the funds held $18,525 and
 * $11,050). A read that returns the rows verbatim, tenant-scoped by the verified
 * `ctx.nonprofitId`, is what lets the answer come from the ledger.
 *
 * Row-bearing: every payload carries the row ids. `list_grant_allocations` is
 * row-CITABLE through the existing `grant_allocation` citation kind (the same
 * kind `grant_spend` mints), registered in CITABLE_ROW_SPECS by the read-tool
 * layer. Funds and budgets have no citation kind in the closed set and stay
 * coarse: the model sees the rows and states them plainly, and no citation is
 * forged for a kind that does not exist. Exported APART from the write cluster
 * so `createActionTools` never sees a read (see grantFundingCapabilities.ts).
 * No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';
import { clampLimit, toNumber } from './helpers.ts';
import { resolveSliceCoverage } from './programTotals.ts';

const MAX_ROWS = 25;

/** A nullable text column, trimmed; null when blank. */
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** Source label inside a JSONB provenance column when present. */
function provenanceSource(value: unknown): string | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? text((value as Record<string, unknown>).source)
    : null;
}

/** A nullable numeric column; null when the row carries nothing numeric. */
function money(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = toNumber(value, Number.NaN);
  return Number.isFinite(n) ? n : null;
}

/** True when a fund row is donor-restricted (net_asset_class first, legacy type fallback). */
function isDonorRestrictedFund(fund: {
  netAssetClass: string | null;
  type: string | null;
}): boolean {
  if (fund.netAssetClass) return fund.netAssetClass === 'with_donor_restrictions';
  const t = (fund.type ?? '').toLowerCase();
  return (
    t === 'temporarily' || t === 'permanently' || t === 'restricted' || t.endsWith('_restricted')
  );
}

// ─── list_funds ────────────────────────────────────────────────────────────────

const listFundsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const limit = clampLimit(args.limit, 1, MAX_ROWS, 10);

  const { data, error } = await ctx.db
    .from('nonprofit_funds')
    .select(
      'id, name, type, balance, program_id, status, net_asset_class, restriction_type, is_board_designated, designation_label, expires_at, updated_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false, error: 'Could not read the funds.' };

  const rows = Array.isArray(data) ? data : [];
  const funds = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      name: text(r.name),
      type: text(r.type),
      balance: money(r.balance),
      programId: text(r.program_id),
      status: text(r.status),
      netAssetClass: text(r.net_asset_class),
      restrictionType: text(r.restriction_type),
      boardDesignated: r.is_board_designated === true,
      designationLabel: text(r.designation_label),
      expiresAt: text(r.expires_at),
      updatedAt: text(r.updated_at),
    };
  });

  const slice = await resolveSliceCoverage(ctx, 'nonprofit_funds', {
    returnedCount: funds.length,
    rawFetchedCount: rows.length,
    limit,
    authoritativeTotalTool: 'get_board_money_pack',
  });

  let restrictedSum = 0;
  let unrestrictedSum = 0;
  for (const f of funds) {
    const bal = typeof f.balance === 'number' && Number.isFinite(f.balance) ? f.balance : 0;
    if (isDonorRestrictedFund(f)) restrictedSum += bal;
    else unrestrictedSum += bal;
  }
  const withDonorRestrictionsTotal = slice.isPartialSample
    ? null
    : Math.round(restrictedSum * 100) / 100;
  const withoutDonorRestrictionsTotal = slice.isPartialSample
    ? null
    : Math.round(unrestrictedSum * 100) / 100;

  return {
    ok: true,
    data: {
      nonprofitId,
      withDonorRestrictionsTotal,
      withoutDonorRestrictionsTotal,
      funds,
      ...slice,
    },
    provenance: { source: 'nonprofit_funds', asOf: new Date().toISOString() },
  };
};

const listFunds: Capability = {
  name: 'list_funds',
  description:
    'List the funds on the books for this organization: each fund by name with its ' +
    'balance, net asset class (with or without donor restrictions), restriction type, ' +
    'board designation and the program it belongs to. Use when the user asks how much is ' +
    'restricted or unrestricted, what funds exist, or what a specific fund holds. This is ' +
    'the ledger figure; never sum recent gifts to answer a fund-balance question.',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum funds to return (1-25). Default 10.',
        minimum: 1,
        maximum: MAX_ROWS,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Funds with balances and restriction facts, newest first.',
    fields: { count: { type: 'number' }, funds: { type: 'array' } },
  },
  preconditions: { requiresAuth: true },
  handler: listFundsHandler,
  tags: ['finance', 'funds', 'restricted-money'],
};

// ─── list_budgets ──────────────────────────────────────────────────────────────

const listBudgetsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const limit = clampLimit(args.limit, 1, MAX_ROWS, 5);

  const { data, error } = await ctx.db
    .from('budgets')
    .select('id, name, fiscal_year, period_start, period_end, status, total_amount, updated_at')
    .eq('nonprofit_id', nonprofitId)
    .order('fiscal_year', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false, error: 'Could not read the budgets.' };

  const budgetRows = Array.isArray(data) ? data : [];
  const budgetIds = budgetRows.map((row) => String((row as Record<string, unknown>).id ?? ''));

  // The line items of the budgets returned, tenant-scoped again on their own
  // column so a stray budget_id can never pull another organization's lines.
  let lineRows: Record<string, unknown>[] = [];
  if (budgetIds.length > 0) {
    const lines = await ctx.db
      .from('budget_line_items')
      .select('id, budget_id, program_id, category, planned_amount')
      .eq('nonprofit_id', nonprofitId)
      .in('budget_id', budgetIds)
      .limit(200);
    if (lines.error) return { ok: false, error: 'Could not read the budget line items.' };
    lineRows = Array.isArray(lines.data) ? (lines.data as Record<string, unknown>[]) : [];
  }

  const budgets = budgetRows.map((row) => {
    const r = row as Record<string, unknown>;
    const id = String(r.id ?? '');
    const lineItems = lineRows
      .filter((line) => String(line.budget_id ?? '') === id)
      .map((line) => ({
        id: String(line.id ?? ''),
        category: text(line.category),
        programId: text(line.program_id),
        plannedAmount: money(line.planned_amount),
      }));
    return {
      id,
      name: text(r.name),
      fiscalYear: typeof r.fiscal_year === 'number' ? r.fiscal_year : null,
      periodStart: text(r.period_start),
      periodEnd: text(r.period_end),
      status: text(r.status),
      totalAmount: money(r.total_amount),
      updatedAt: text(r.updated_at),
      lineItems,
    };
  });

  const slice = await resolveSliceCoverage(ctx, 'budgets', {
    returnedCount: budgets.length,
    rawFetchedCount: budgetRows.length,
    limit,
    authoritativeTotalTool: 'get_board_money_pack',
  });

  return {
    ok: true,
    data: { nonprofitId, budgets, ...slice },
    provenance: { source: 'budgets', asOf: new Date().toISOString() },
  };
};

const listBudgets: Capability = {
  name: 'list_budgets',
  description:
    'List the operating budgets this organization has set up, newest fiscal year first, ' +
    'each with its period, status, total and line items (category, program, planned ' +
    'amount). Use when the user asks whether a budget exists, what was planned for a ' +
    'category or program, or how a fiscal year is budgeted. An empty result means no ' +
    'budget is on file; say so rather than describing one.',
  access: 'read',
  scope: 'workspace',
  domain: 'finance',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum budgets to return (1-25). Default 5.',
        minimum: 1,
        maximum: MAX_ROWS,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Budgets with their line items.',
    fields: { count: { type: 'number' }, budgets: { type: 'array' } },
  },
  preconditions: { requiresAuth: true },
  handler: listBudgetsHandler,
  tags: ['finance', 'budgets'],
};

// ─── list_grant_allocations ────────────────────────────────────────────────────

const listGrantAllocationsHandler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'No organization in context' };
  const limit = clampLimit(args.limit, 1, MAX_ROWS, 10);
  const grantId = text(args.grant_id);

  let query = ctx.db
    .from('grant_allocations')
    .select(
      'id, grant_id, program_id, allocated_amount, status, cost_category, restriction_basis, time_window_start, time_window_end, currency, updated_at',
    )
    .eq('nonprofit_id', nonprofitId);
  if (grantId) query = query.eq('grant_id', grantId);
  const { data, error } = await query
    .order('updated_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) return { ok: false, error: 'Could not read the grant allocations.' };

  const rows = Array.isArray(data) ? data : [];
  const allocations = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      grantId: text(r.grant_id),
      programId: text(r.program_id),
      amount: money(r.allocated_amount),
      status: text(r.status),
      costCategory: text(r.cost_category),
      restrictionBasis: text(r.restriction_basis),
      windowStart: text(r.time_window_start),
      windowEnd: text(r.time_window_end),
      currency: text(r.currency),
      sourceSystem: provenanceSource(r.provenance),
      updatedAt: text(r.updated_at),
    };
  });

  const slice = await resolveSliceCoverage(ctx, 'grant_allocations', {
    returnedCount: allocations.length,
    rawFetchedCount: rows.length,
    limit,
    authoritativeTotalTool: 'get_reporting_readiness',
    filters: grantId ? { eq: [['grant_id', grantId]] } : undefined,
  });

  return {
    ok: true,
    data: { nonprofitId, allocations, ...slice },
    provenance: { source: 'grant_allocations', asOf: new Date().toISOString() },
  };
};

const listGrantAllocations: Capability = {
  name: 'list_grant_allocations',
  description:
    'List how awarded grant money has been allocated to programs: each allocation with ' +
    'its grant, program, amount, status (proposed, approved) and cost category. Use when ' +
    'the user asks where a grant is allocated, how much of it is committed, or whether a ' +
    'proposed allocation was approved. Pass grant_id (from list_awarded_grants) to scope ' +
    'to one grant. Cite an allocation as [grant_allocation:<id>].',
  access: 'read',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      grant_id: {
        type: 'string',
        description: 'Optional awarded-grant id to scope the allocations to.',
      },
      limit: {
        type: 'integer',
        description: 'Maximum allocations to return (1-25). Default 10.',
        minimum: 1,
        maximum: MAX_ROWS,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Grant allocations with the ids a citation references.',
    fields: { count: { type: 'number' }, allocations: { type: 'array' } },
  },
  preconditions: { requiresAuth: true },
  handler: listGrantAllocationsHandler,
  tags: ['grants', 'finance', 'funding', 'operating-loop'],
};

/** The three ledger reads, read-only, never spread into the write cluster. */
export const FINANCE_LEDGER_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  listFunds,
  listBudgets,
  listGrantAllocations,
]);
