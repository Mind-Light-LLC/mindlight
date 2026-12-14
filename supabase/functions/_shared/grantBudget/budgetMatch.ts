/**
 * Pure match/cost-share selector and grant_data_tables payload serializer.
 */
import type {
  ActiveNonprofitFundRow,
  GrantBudgetDataTablePayload,
  GrantBudgetLineItem,
} from './types.ts';

const DATA_COLUMNS: Array<Record<string, unknown>> = [
  { key: 'category', label: 'Category', type: 'text', width: 180 },
  { key: 'line_item', label: 'Line Item', type: 'text', width: 220 },
  { key: 'kind', label: 'Cost Type', type: 'text', width: 110 },
  { key: 'requested', label: 'Amount Requested', type: 'currency', totals: true },
  { key: 'match', label: 'Matching Funds', type: 'currency', totals: true },
  { key: 'total', label: 'Total Cost', type: 'currency', totals: true },
  { key: 'source_citation', label: 'Source Citation', type: 'text', width: 220 },
];

export const toCents = (n: number): number => (Number.isFinite(n) ? Math.round(n * 100) : 0);
export const fromCents = (c: number): number => Math.round(c) / 100;

export function selectMatchLines(
  funds: ActiveNonprofitFundRow[],
  reqCents: number,
  matchReq: boolean | null,
  matchPct: number | null,
  pid: string | null | undefined,
  warnings: string[],
) {
  if (matchReq !== true && !(matchPct != null && matchPct > 0)) {
    return { matchCents: 0, matchLines: [] as GrantBudgetLineItem[] };
  }
  const now = Date.now();
  const eligible = funds
    .filter(
      (f) =>
        f.status === 'active' &&
        !f.is_agency_fund &&
        Number.isFinite(f.balance) &&
        f.balance > 0 &&
        !(f.expires_at && Date.parse(f.expires_at) <= now) &&
        f.type !== 'permanently' &&
        f.restriction_type !== 'perpetual' &&
        (f.type === 'temporarily' || f.net_asset_class === 'with_donor_restrictions'
          ? !pid || f.program_id === null || f.program_id === pid
          : true),
    )
    .sort(
      (a, b) =>
        (pid && a.program_id === pid ? 0 : 1) - (pid && b.program_id === pid ? 0 : 1) ||
        b.balance - a.balance ||
        a.id.localeCompare(b.id),
    );
  const avail = eligible.reduce((s, f) => s + toCents(f.balance), 0);
  const pct = matchPct != null && Number.isFinite(matchPct) ? Math.max(0, matchPct) : 0;
  const needed = pct > 0 ? Math.ceil((reqCents * pct) / 100) : 0;
  if (needed > avail) {
    warnings.push(
      `Match shortfall: requires $${fromCents(needed).toFixed(2)} (${pct}%), available $${fromCents(avail).toFixed(2)}.`,
    );
  } else if (matchReq === true && pct === 0 && avail === 0) {
    warnings.push(
      'Match required by RFP, but no eligible active nonprofit_funds balance is available.',
    );
  }
  let rem = needed > 0 ? Math.min(avail, needed) : Math.min(avail, reqCents);
  const matchLines: GrantBudgetLineItem[] = [];
  for (const f of eligible) {
    if (rem <= 0) break;
    const take = Math.min(toCents(f.balance), rem);
    if (take <= 0) continue;
    rem -= take;
    matchLines.push({
      id: `match:${f.id}`,
      category: 'Matching Funds',
      label: `Match: ${f.name}`,
      amount: fromCents(take),
      kind: 'match',
      citation: { sourceTable: 'nonprofit_funds', recordId: f.id },
    });
  }
  return { matchCents: matchLines.reduce((s, l) => s + toCents(l.amount), 0), matchLines };
}

export const toBudgetDataTablePayload = (
  title: string,
  lines: GrantBudgetLineItem[],
): GrantBudgetDataTablePayload => ({
  title,
  template_key: 'grant_budget_v1',
  columns: DATA_COLUMNS,
  rows: lines.map((l) => ({
    id: l.id,
    category: l.category,
    line_item: l.label,
    kind: l.kind,
    requested: l.kind === 'match' ? 0 : l.amount,
    match: l.kind === 'match' ? l.amount : 0,
    total: l.amount,
    source_citation: `${l.citation.sourceTable}:${l.citation.recordId}`,
  })),
});
