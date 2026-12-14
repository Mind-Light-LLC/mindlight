/**
 * Deterministic Grant Budget table builder strictly over confirmed finance data.
 * Never fabricates line items or uses unconfirmed Form 990 revenue as confirmed ledger data.
 */
import { fromCents, selectMatchLines, toBudgetDataTablePayload, toCents } from './budgetMatch.ts';
import * as T from './types.ts';

const EXPENSE_TYPES = new Set(['expense', 'debit', 'bill', 'check']);
const norm = (v: string | null | undefined, fb: string): string => (v?.trim() ? v.trim() : fb);

function scopeByProgram<Row extends { program_id: string | null }>(
  rows: Row[],
  pid: string | null | undefined,
  msg: string,
  warnings: string[],
): Row[] {
  if (!pid || rows.length === 0) return rows;
  const scoped = rows.filter((r) => r.program_id === pid);
  if (scoped.length > 0) return scoped;
  const org = rows.filter((r) => r.program_id === null);
  if (org.length > 0) warnings.push(msg);
  return org;
}

function selectDirectLines(
  input: T.ConfirmedFinanceInput,
  opts: T.BuildGrantBudgetOptions,
  warnings: string[],
): T.GrantBudgetLineItem[] {
  const activeIds = new Set(input.budgets.filter((b) => b.status === 'active').map((b) => b.id));
  const archived = new Set(input.budgets.filter((b) => b.status === 'archived').map((b) => b.id));
  const allowed = opts.budgetId ? new Set([opts.budgetId]) : activeIds.size > 0 ? activeIds : null;
  const elig = input.budgetLineItems.filter(
    (i) =>
      Number.isFinite(i.planned_amount) &&
      i.planned_amount > 0 &&
      !archived.has(i.budget_id) &&
      (allowed ? allowed.has(i.budget_id) : input.budgets.length === 0),
  );
  const orgWarn = `No budget_line_items matched program_id ${opts.programId}; used org-level lines.`;
  const chosen = scopeByProgram(elig, opts.programId, orgWarn, warnings);
  if (chosen.length > 0) {
    return chosen.map((r) => ({
      id: `bli:${r.id}`,
      category: norm(r.category, 'Program Operations'),
      label: norm(r.notes, norm(r.category, 'Program Line Item')),
      amount: fromCents(toCents(r.planned_amount)),
      kind: 'direct',
      citation: { sourceTable: 'budget_line_items', recordId: r.id },
    }));
  }
  const verified = input.verifiedTransactions.filter((t) => {
    const ok =
      Number.isFinite(t.amount) &&
      t.amount > 0 &&
      !t.is_agency_transaction &&
      !t.is_noncash &&
      t.allowability_status !== 'not_allowed' &&
      EXPENSE_TYPES.has(t.transaction_type.trim().toLowerCase());
    const st = (t.status ?? '').trim().toLowerCase();
    return (
      ok &&
      Boolean(
        t.reconciled_at ||
        t.approved_at ||
        t.approved_by ||
        st === 'approved' ||
        st === 'reconciled',
      )
    );
  });
  const txWarn = `No verified transactions matched program_id ${opts.programId}; used org-level expenses.`;
  const txs = scopeByProgram(verified, opts.programId, txWarn, warnings);
  const byCat = new Map<string, { cents: number; ids: string[] }>();
  for (const tx of txs) {
    const cat = norm(tx.category, 'General Program Expenses');
    const agg = byCat.get(cat) ?? { cents: 0, ids: [] };
    agg.cents += toCents(tx.amount);
    agg.ids.push(tx.id);
    byCat.set(cat, agg);
  }
  return [...byCat.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([cat, agg]) => ({
      id: `tx:${cat.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      category: cat,
      label: `${cat} (verified ledger spend)`,
      amount: fromCents(agg.cents),
      kind: 'direct',
      citation: { sourceTable: 'financial_transactions', recordId: agg.ids[0], recordIds: agg.ids },
    }));
}

function computeIndirect(
  directCents: number,
  capPct: number | null,
  opts: T.BuildGrantBudgetOptions,
  cit: T.GrantBudgetCitation,
  warnings: string[],
) {
  const { requestedIndirectAmount: rAmt, requestedIndirectRatePct: rPct } = opts;
  const req =
    rAmt != null && Number.isFinite(rAmt)
      ? Math.max(0, toCents(rAmt))
      : rPct != null && Number.isFinite(rPct)
        ? Math.max(0, Math.floor((directCents * rPct) / 100))
        : 0;
  let applied = req;
  if (req > 0 && capPct != null && Number.isFinite(capPct)) {
    const cap = Math.max(0, capPct);
    const maxC = Math.max(0, toCents(Math.floor((directCents / 100) * (cap / 100) * 100) / 100));
    if (req > maxC) {
      warnings.push(
        `Indirect $${fromCents(req).toFixed(2)} exceeds ${cap}% cap; clamped to $${fromCents(maxC).toFixed(2)}.`,
      );
      applied = maxC;
    }
  }
  if (applied <= 0) return { indirectCents: 0, indirectLine: null as T.GrantBudgetLineItem | null };
  const line: T.GrantBudgetLineItem = {
    id: 'indirect:cap-adjusted',
    category: 'Indirect Costs',
    label: 'Indirect Costs',
    amount: fromCents(applied),
    kind: 'indirect',
    citation: cit,
  };
  return { indirectCents: applied, indirectLine: line };
}

export function buildGrantBudgetTable(
  input: T.ConfirmedFinanceInput,
  constraintsInput?: T.RfpConstraintSource,
  options: T.BuildGrantBudgetOptions = {},
): T.GrantBudgetTable {
  const c = T.toRfpBudgetConstraints(constraintsInput);
  const warnings: string[] = [];
  const f990 = input.unconfirmedForm990Revenue;
  const excludedUnconfirmedSources: T.ExcludedUnconfirmedSource[] =
    f990 != null && Number.isFinite(f990) && f990 > 0
      ? [
          {
            sourceClass: input.unconfirmedForm990SourceClass ?? 'form_990_unconfirmed',
            label: 'IRS Form 990 reported revenue',
            amount: fromCents(toCents(f990)),
            fiscalYear: input.unconfirmedForm990FiscalYear ?? null,
            reason: 'Unconfirmed Form 990 revenue is excluded from grant budget construction.',
          },
        ]
      : [];
  const directLines = selectDirectLines(input, options, warnings);
  const title = options.title ?? 'Grant Project Budget';
  const pack = (
    dc: number,
    ic: number,
    mc: number,
    lines: T.GrantBudgetLineItem[],
  ): T.GrantBudgetTable => {
    const rc = dc + ic;
    return {
      directTotal: fromCents(dc),
      indirectAmount: fromCents(ic),
      indirectRatePct: dc > 0 ? Math.round((ic / dc) * 10000) / 100 : 0,
      matchAmount: fromCents(mc),
      matchPercentAchieved: rc > 0 ? Math.round((mc / rc) * 10000) / 100 : 0,
      totalRequested: fromCents(rc),
      totalProjectCost: fromCents(rc + mc),
      lines,
      warnings,
      excludedUnconfirmedSources,
      dataTablePayload: toBudgetDataTablePayload(title, lines),
    };
  };
  if (directLines.length === 0) {
    warnings.push(
      'No confirmed budget_line_items or approved/reconciled expense transactions; abstained.',
    );
    return pack(0, 0, 0, []);
  }
  const dc = directLines.reduce((s, l) => s + toCents(l.amount), 0);
  const ab = input.budgets.find((b) => b.status === 'active');
  const cit = ab ? ({ sourceTable: 'budgets', recordId: ab.id } as const) : directLines[0].citation;
  const { indirectCents: ic, indirectLine } = computeIndirect(
    dc,
    c.indirectCostCapPct,
    options,
    cit,
    warnings,
  );
  const { matchCents: mc, matchLines } = selectMatchLines(
    input.activeFunds,
    dc + ic,
    c.matchRequired,
    c.matchPercent,
    options.programId,
    warnings,
  );
  return pack(dc, ic, mc, [...directLines, ...(indirectLine ? [indirectLine] : []), ...matchLines]);
}
