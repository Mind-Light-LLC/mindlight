/**
 * Pure RFP budget constraint checks: award ceiling/floor, indirect cap, and match shortfall.
 */
import type * as GB from './types.ts';

export const mkIssue = (
  code: GB.BudgetDiscrepancyCode,
  sectionId: string,
  quote: string,
  expectedAmount: number | null,
  claimedAmount: number | null,
  message: string,
  citation: GB.GrantBudgetCitation | null = null,
  category?: string,
): GB.BudgetNarrativeDiscrepancy => ({
  code,
  severity: 'error',
  sectionId,
  quote,
  expectedAmount,
  claimedAmount,
  message,
  citation,
  ...(category ? { category } : {}),
});

export function checkTableConstraints(
  tbl: GB.GrantBudgetTable,
  amtReq: number | null | undefined,
  c: GB.RfpBudgetConstraints,
  secId: string,
  tol: number,
  out: GB.BudgetNarrativeDiscrepancy[],
): void {
  const add = (
    code: GB.BudgetDiscrepancyCode,
    q: string,
    exp: number | null,
    got: number | null,
    msg: string,
    cit: GB.GrantBudgetCitation | null = null,
    cat?: string,
  ) => out.push(mkIssue(code, secId, q, exp, got, msg, cit, cat));

  const ceilVal = Math.max(amtReq ?? 0, tbl.totalRequested);
  if (c.amountMax != null && ceilVal > c.amountMax + 1e-6) {
    const m = `Requested $${ceilVal.toFixed(2)} exceeds ceiling $${c.amountMax.toFixed(2)}.`;
    add('exceeds_award_ceiling', `Requested $${ceilVal.toFixed(2)}`, c.amountMax, ceilVal, m);
  }
  const pos = [amtReq, tbl.totalRequested].filter((v): v is number => v != null && v > 0);
  const floorVal = pos.length > 0 ? Math.min(...pos) : null;
  if (c.amountMin != null && floorVal != null && floorVal < c.amountMin - 1e-6) {
    const m = `Requested $${floorVal.toFixed(2)} below floor $${c.amountMin.toFixed(2)}.`;
    add('below_award_floor', `Requested $${floorVal.toFixed(2)}`, c.amountMin, floorVal, m);
  }
  if (c.indirectCostCapPct != null && tbl.directTotal > 0) {
    const cap = Math.floor((Math.round(tbl.directTotal * 100) * c.indirectCostCapPct) / 100) / 100;
    const cit = tbl.lines.find((l) => l.kind === 'indirect')?.citation ?? null;
    if (tbl.indirectAmount > cap + 0.01 || tbl.indirectRatePct > c.indirectCostCapPct + 0.01) {
      const m = `Indirect exceeds ${c.indirectCostCapPct}% cap ($${cap.toFixed(2)}).`;
      const q = `Indirect $${tbl.indirectAmount.toFixed(2)}`;
      add('indirect_cap_exceeded', q, cap, tbl.indirectAmount, m, cit, 'Indirect Costs');
    }
  }
  const baseReq = tbl.totalRequested > 0 ? tbl.totalRequested : (amtReq ?? 0);
  if ((c.matchRequired === true || (c.matchPercent ?? 0) > 0) && baseReq > 0) {
    const cit = tbl.lines.find((l) => l.kind === 'match')?.citation ?? null;
    if (c.matchPercent != null && c.matchPercent > 0) {
      const req = Math.ceil((Math.round(baseReq * 100) * c.matchPercent) / 100) / 100;
      if (tbl.matchAmount + tol < req) {
        const m = `Match $${tbl.matchAmount.toFixed(2)} below ${c.matchPercent}% ($${req.toFixed(2)}).`;
        const q = `Match $${tbl.matchAmount.toFixed(2)}`;
        add('match_shortfall', q, req, tbl.matchAmount, m, cit, 'Matching Funds');
      }
    } else if (c.matchRequired === true && tbl.matchAmount <= 0) {
      const m = 'RFP requires match/cost-share; confirmed match is $0.00.';
      add('match_shortfall', 'Required match is $0.00', null, 0, m, null, 'Matching Funds');
    }
  }
}
