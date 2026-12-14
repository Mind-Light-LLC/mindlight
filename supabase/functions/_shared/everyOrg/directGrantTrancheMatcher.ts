/**
 * Plaid deposit-to-grant-tranche auto-matching helpers for direct foundation
 * settlement. Re-exported from `./directGrantSettlement.ts`.
 * No `any`. No em dashes.
 */

import type { GrantRestrictionType } from './directGrantSettlement.ts';

const STOP_WORDS: ReadonlySet<string> = new Set([
  'the',
  'and',
  'for',
  'inc',
  'llc',
  'org',
  'fund',
  'trust',
  'grant',
  'foundation',
  'charitable',
  'philanthropy',
  'payment',
  'wire',
  'ach',
  'credit',
  'deposit',
]);

export interface PlaidDepositEvent {
  readonly plaidTransactionId: string;
  readonly plaidAccountId: string;
  readonly amountDollars: number;
  readonly postedDate: string;
  readonly name: string;
  readonly merchantName?: string | null;
  readonly pending: boolean;
}

export interface ExpectedGrantTranche {
  readonly trancheId: string;
  readonly grantId: string;
  readonly awardNumber: string;
  readonly foundationName: string;
  readonly expectedAmountDollars: number;
  readonly expectedDate: string;
  readonly settlementReference: string;
  readonly receivingPlaidAccountId?: string | null;
  readonly restrictionType: GrantRestrictionType;
  readonly status: 'scheduled' | 'awaiting_settlement' | 'settled' | 'cancelled';
}

export interface DepositMatchOptions {
  readonly dateWindowDays?: number;
  readonly amountToleranceDollars?: number;
  readonly maxWireFeeVarianceDollars?: number;
  readonly minAutoMatchScore?: number;
}

export interface TrancheMatchCandidate {
  readonly trancheId: string;
  readonly grantId: string;
  readonly awardNumber: string;
  readonly score: number;
  readonly amountDeltaDollars: number;
  readonly exactAmount: boolean;
  readonly reasons: readonly string[];
}

export interface DepositTrancheMatchResult {
  readonly status: 'auto_matched' | 'needs_review' | 'unmatched';
  readonly reason: string;
  readonly matchedTrancheId: string | null;
  readonly grantId: string | null;
  readonly confidence: number;
  readonly reasons: readonly string[];
  readonly candidates: readonly TrancheMatchCandidate[];
  readonly reconciliationMeta: Record<string, unknown> | null;
}

const roundCents = (n: number): number => Math.round(n * 100) / 100;

function daysBetween(isoA: string, isoB: string): number {
  const a = Date.parse(`${isoA.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${isoB.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.abs(Math.round((a - b) / 86_400_000));
}

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));
}

function unmatchedResult(reason: string, reasons: readonly string[]): DepositTrancheMatchResult {
  return {
    status: 'unmatched',
    reason,
    matchedTrancheId: null,
    grantId: null,
    confidence: 0,
    reasons,
    candidates: [],
    reconciliationMeta: null,
  };
}

/**
 * Matches a settled Plaid bank deposit against open expected foundation grant tranches.
 * Requires exact amount match (within tolerance) and non-ambiguous confidence for
 * auto-match; surfaces wire-fee variances or close ties as `needs_review`.
 */
export function matchPlaidDepositToGrantTranche(
  deposit: PlaidDepositEvent,
  tranches: readonly ExpectedGrantTranche[],
  options?: DepositMatchOptions,
): DepositTrancheMatchResult {
  if (deposit.pending) {
    return unmatchedResult('deposit_pending', ['Plaid deposit is still pending']);
  }
  const depositAmount = roundCents(deposit.amountDollars);
  if (!(depositAmount > 0)) {
    return unmatchedResult('not_a_deposit', ['Transaction amount is not a positive deposit']);
  }

  const dateWindow = options?.dateWindowDays ?? 14;
  const amountTol = options?.amountToleranceDollars ?? 0.01;
  const maxWireFee = options?.maxWireFeeVarianceDollars ?? 50;
  const minAutoScore = options?.minAutoMatchScore ?? 0.8;
  const haystack = `${deposit.name} ${deposit.merchantName ?? ''}`.toUpperCase();
  const haystackLower = haystack.toLowerCase();

  const openTranches = tranches.filter(
    (t) => t.status === 'scheduled' || t.status === 'awaiting_settlement',
  );
  const scored: TrancheMatchCandidate[] = [];

  for (const tranche of openTranches) {
    const expected = roundCents(tranche.expectedAmountDollars);
    const delta = roundCents(expected - depositAmount);
    const exactAmount = Math.abs(delta) <= amountTol;
    const plausibleWireFee = delta > amountTol && delta <= maxWireFee;
    if (!exactAmount && !plausibleWireFee) continue;

    let score = exactAmount ? 0.35 : 0.15;
    const reasons: string[] = [
      exactAmount ? 'exact_amount_match' : `possible_wire_fee_deduction_${delta.toFixed(2)}`,
    ];

    const refUpper = tranche.settlementReference.trim().toUpperCase();
    const awardUpper = tranche.awardNumber.trim().toUpperCase();
    if (refUpper && haystack.includes(refUpper)) {
      score += 0.4;
      reasons.push('settlement_reference_match');
    } else if (awardUpper.length >= 4 && haystack.includes(awardUpper)) {
      score += 0.25;
      reasons.push('award_number_match');
    }

    const tokens = significantTokens(tranche.foundationName);
    const matchedTokens = tokens.filter((tok) => haystackLower.includes(tok));
    if (tokens.length > 0 && matchedTokens.length > 0) {
      score += Math.round(0.2 * (matchedTokens.length / tokens.length) * 100) / 100;
      reasons.push('foundation_name_match');
    }

    if (
      tranche.receivingPlaidAccountId &&
      tranche.receivingPlaidAccountId === deposit.plaidAccountId
    ) {
      score += 0.1;
      reasons.push('receiving_account_match');
    }

    const dayDiff = daysBetween(deposit.postedDate, tranche.expectedDate);
    if (dayDiff <= dateWindow) {
      score += Math.round(0.1 * (1 - dayDiff / (dateWindow + 1)) * 100) / 100;
      reasons.push('within_expected_date_window');
    }

    scored.push({
      trancheId: tranche.trancheId,
      grantId: tranche.grantId,
      awardNumber: tranche.awardNumber,
      score: Math.min(1, Math.round(score * 100) / 100),
      amountDeltaDollars: delta,
      exactAmount,
      reasons,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return unmatchedResult('no_matching_tranche', []);

  const top = scored[0];
  const second = scored[1];
  const ambiguous = Boolean(second && top.score - second.score < 0.1);
  const matchedTranche = openTranches.find((t) => t.trancheId === top.trancheId)!;

  if (top.exactAmount && !ambiguous && top.score >= minAutoScore) {
    return {
      status: 'auto_matched',
      reason: 'exact_tranche_match',
      matchedTrancheId: top.trancheId,
      grantId: top.grantId,
      confidence: top.score,
      reasons: top.reasons,
      candidates: scored,
      reconciliationMeta: {
        reconciliation_kind: 'direct_foundation_grant_tranche',
        match_status: 'auto_matched',
        plaid_transaction_id: deposit.plaidTransactionId,
        plaid_account_id: deposit.plaidAccountId,
        grant_id: matchedTranche.grantId,
        tranche_id: matchedTranche.trancheId,
        award_number: matchedTranche.awardNumber,
        settlement_reference: matchedTranche.settlementReference,
        restriction_type: matchedTranche.restrictionType,
        matched_score: top.score,
        match_reasons: top.reasons,
      },
    };
  }

  return {
    status: 'needs_review',
    reason: ambiguous
      ? 'ambiguous_multiple_tranches'
      : !top.exactAmount
        ? 'wire_fee_or_partial_variance'
        : 'below_auto_match_threshold',
    matchedTrancheId: null,
    grantId: null,
    confidence: top.score,
    reasons: top.reasons,
    candidates: scored,
    reconciliationMeta: null,
  };
}
