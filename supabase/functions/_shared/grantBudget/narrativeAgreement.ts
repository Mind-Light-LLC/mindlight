/**
 * Deterministic narrative-vs-budget agreement checker.
 */
import * as P from './claimParser.ts';
import { checkTableConstraints, mkIssue } from './constraintChecks.ts';
import {
  toRfpBudgetConstraints,
  type BudgetDiscrepancyCode,
  type BudgetNarrativeAgreementResult,
  type BudgetNarrativeDiscrepancy,
  type CheckBudgetNarrativeAgreementInput,
  type GrantBudgetCitation,
  type GrantBudgetTable,
  type RfpBudgetConstraints,
} from './types.ts';

function inspectClause(
  clause: string,
  secId: string,
  tbl: GrantBudgetTable,
  c: RfpBudgetConstraints,
  capAmt: number | null,
  tol: number,
  out: BudgetNarrativeDiscrepancy[],
): boolean {
  if (P.HISTORICAL_RE.test(clause)) return false;
  const add = (
    code: BudgetDiscrepancyCode,
    exp: number | null,
    got: number | null,
    msg: string,
    cit: GrantBudgetCitation | null = null,
    cat?: string,
  ) => out.push(mkIssue(code, secId, clause, exp, got, msg, cit, cat));

  const claims = P.parseMonetaryClaims(clause);
  const isInd = P.INDIRECT_RE.test(clause);
  const indCit = tbl.lines.find((l) => l.kind === 'indirect')?.citation ?? null;
  if (isInd && c.indirectCostCapPct != null && claims.length === 0) {
    const pct = P.parseIndirectRatePct(clause);
    if (pct != null && pct > c.indirectCostCapPct + 0.01) {
      const m = `Narrative claims ${pct}% indirect vs ${c.indirectCostCapPct}% cap.`;
      add('indirect_cap_exceeded', capAmt, null, m, indCit, 'Indirect Costs');
    }
  }

  let sawTotal = false;
  for (const { amount: amt, afterText } of claims) {
    if (isInd) {
      if (capAmt != null && amt > capAmt + 0.01) {
        const m = `Indirect $${amt.toFixed(2)} exceeds cap ($${capAmt.toFixed(2)}).`;
        add('indirect_cap_exceeded', capAmt, amt, m, indCit, 'Indirect Costs');
      } else if (Math.abs(amt - tbl.indirectAmount) > tol) {
        const code = tbl.indirectAmount === 0 ? 'unbudgeted_narrative_claim' : 'category_mismatch';
        const m = `Indirect $${amt.toFixed(2)} mismatches $${tbl.indirectAmount.toFixed(2)}.`;
        add(code, tbl.indirectAmount, amt, m, indCit, 'Indirect Costs');
      }
      continue;
    }
    if (P.MATCH_RE.test(clause)) {
      if (Math.abs(amt - tbl.matchAmount) > tol) {
        const code = tbl.matchAmount === 0 ? 'unbudgeted_narrative_claim' : 'category_mismatch';
        const cit = tbl.lines.find((l) => l.kind === 'match')?.citation ?? null;
        const m = `Match $${amt.toFixed(2)} mismatches $${tbl.matchAmount.toFixed(2)}.`;
        add(code, tbl.matchAmount, amt, m, cit, 'Matching Funds');
      }
      continue;
    }
    if (P.PROJECT_COST_RE.test(clause)) {
      if (Math.abs(amt - tbl.totalProjectCost) > tol) {
        const m = `Project cost $${amt.toFixed(2)} mismatches $${tbl.totalProjectCost.toFixed(2)}.`;
        add('total_mismatch', tbl.totalProjectCost, amt, m);
      }
      continue;
    }
    const matched = P.matchBudgetLineGroup(clause, tbl.lines);
    if (matched) {
      if (Math.abs(amt - matched.expectedAmount) > tol) {
        const l = matched.lines[0];
        const m = `${l.category} $${amt.toFixed(2)} mismatches $${matched.expectedAmount.toFixed(2)}.`;
        add('category_mismatch', matched.expectedAmount, amt, m, l.citation, l.category);
      }
      continue;
    }
    if (
      P.TOTAL_REQ_RE.test(clause) ||
      (P.GENERIC_REQ_RE.test(clause) && !/\bfor\s+[a-z][a-z\s]{2,}/i.test(afterText))
    ) {
      sawTotal = true;
      if (Math.abs(amt - tbl.totalRequested) > tol) {
        const m = `Request $${amt.toFixed(2)} mismatches $${tbl.totalRequested.toFixed(2)}.`;
        add('total_mismatch', tbl.totalRequested, amt, m);
      }
      if (
        c.amountMax != null &&
        amt > c.amountMax + 1e-6 &&
        !out.some((d) => d.code === 'exceeds_award_ceiling')
      ) {
        const m = `Request $${amt.toFixed(2)} exceeds ceiling $${c.amountMax.toFixed(2)}.`;
        add('exceeds_award_ceiling', c.amountMax, amt, m);
      }
      if (
        c.amountMin != null &&
        amt > 0 &&
        amt < c.amountMin - 1e-6 &&
        !out.some((d) => d.code === 'below_award_floor')
      ) {
        const m = `Request $${amt.toFixed(2)} below floor $${c.amountMin.toFixed(2)}.`;
        add('below_award_floor', c.amountMin, amt, m);
      }
      continue;
    }
    add(
      'unbudgeted_narrative_claim',
      0,
      amt,
      `Claim $${amt.toFixed(2)} has no matching budget line.`,
    );
  }
  return sawTotal;
}

export function checkBudgetNarrativeAgreement(
  input: CheckBudgetNarrativeAgreementInput,
): BudgetNarrativeAgreementResult {
  const c = toRfpBudgetConstraints(input.constraints);
  const rawTol = input.toleranceDollars;
  const tol = rawTol != null && Number.isFinite(rawTol) ? Math.max(0, rawTol) : 1;
  const { budgetTable: tbl, amountRequested: amtReq, sections } = input;
  const budgetSec = sections.find((s) => /budget/i.test(s.title ?? '') || s.kind === 'budget');
  const primarySec = budgetSec?.sectionId ?? sections[0]?.sectionId ?? 'application_budget';
  const out: BudgetNarrativeDiscrepancy[] = [];
  checkTableConstraints(tbl, amtReq, c, primarySec, tol, out);
  const capPct = c.indirectCostCapPct;
  const capAmt =
    capPct != null && tbl.directTotal > 0
      ? Math.floor((Math.round(tbl.directTotal * 100) * capPct) / 100) / 100
      : null;
  let sawTotal = false;
  for (const sec of sections)
    for (const cl of P.splitClauses(sec.content))
      if (inspectClause(cl, sec.sectionId, tbl, c, capAmt, tol, out)) sawTotal = true;
  if (
    !sawTotal &&
    amtReq != null &&
    tbl.totalRequested > 0 &&
    Math.abs(amtReq - tbl.totalRequested) > tol
  ) {
    const q = `application.amount_requested = $${amtReq.toFixed(2)}`;
    const m = `Application amount_requested ($${amtReq.toFixed(2)}) mismatches $${tbl.totalRequested.toFixed(2)}.`;
    out.push(mkIssue('total_mismatch', primarySec, q, tbl.totalRequested, amtReq, m));
  }
  return { agreed: out.length === 0, discrepancies: out };
}
