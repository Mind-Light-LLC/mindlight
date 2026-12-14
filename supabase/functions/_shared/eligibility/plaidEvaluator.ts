/**
 * Deterministic Plaid Income (Payroll + Bank) + Identity + Balances Evaluator.
 * Evaluates raw Plaid API responses in memory, combines with a signed
 * household-size attestation, emits signed zero-PII claims, and discards all
 * raw bank/payroll/address payloads. Deno runtime, zero `any`, zero em dashes.
 */

import {
  classifyIncomeFplBand,
  hmacSha256Hex,
  sha256Hex,
  type CompiledZeroPiiClaim,
} from './compiler.ts';

export interface PlaidPayrollIncomePaystub {
  readonly pay_period_details?: {
    readonly pay_date?: string | null;
    readonly gross_earnings?: number | null;
    readonly pay_frequency?: string | null;
  } | null;
  readonly earnings?: {
    readonly total?: {
      readonly current_amount?: number | null;
      readonly ytd_amount?: number | null;
    } | null;
  } | null;
}

export interface PlaidPayrollIncomePayload {
  readonly items?: ReadonlyArray<{
    readonly payroll_income?: ReadonlyArray<{
      readonly pay_stubs?: readonly PlaidPayrollIncomePaystub[];
    }>;
  }>;
}

export interface PlaidBankIncomeSource {
  readonly income_category?: string | null;
  readonly start_date?: string | null;
  readonly end_date?: string | null;
  readonly historical_summary?: ReadonlyArray<{
    readonly total_amount?: number | null;
  }>;
  readonly forecasted_average_monthly_income?: number | null;
  readonly historical_average_monthly_income?: number | null;
}

export interface PlaidBankIncomePayload {
  readonly bank_income?: ReadonlyArray<{
    readonly items?: ReadonlyArray<{
      readonly bank_income_sources?: readonly PlaidBankIncomeSource[];
    }>;
  }>;
}

export interface PlaidIdentityPayload {
  readonly accounts?: ReadonlyArray<{
    readonly owners?: ReadonlyArray<{
      readonly addresses?: ReadonlyArray<{
        readonly primary?: boolean;
        readonly data?: {
          readonly region?: string | null;
          readonly postal_code?: string | null;
        } | null;
      }>;
    }>;
  }>;
}

export interface PlaidBalancesPayload {
  readonly accounts?: ReadonlyArray<{
    readonly type?: string | null;
    readonly subtype?: string | null;
    readonly balances?: {
      readonly available?: number | null;
      readonly current?: number | null;
    } | null;
  }>;
}

export interface HouseholdAttestationInput {
  readonly householdSize: number;
  readonly attestedAtIso: string;
  readonly attestationStatement: string;
}

export interface PlaidEvaluationInput {
  readonly payrollIncome?: PlaidPayrollIncomePayload | null;
  readonly bankIncome?: PlaidBankIncomePayload | null;
  readonly identity?: PlaidIdentityPayload | null;
  readonly balances?: PlaidBalancesPayload | null;
  readonly householdAttestation: HouseholdAttestationInput;
  readonly referenceId: string;
}

export interface PlaidEvaluationVerdict {
  readonly status: 'verified' | 'insufficient_data';
  readonly reason?: string;
  readonly ruleProvenance: {
    readonly fplYear: 2026;
    readonly incomeBasis: 'gross_payroll' | 'bank_income_forecast' | 'unavailable';
    readonly maxAgeDays: 90;
    readonly assetBand: string;
    readonly householdAttestationHash: string;
  };
  readonly claims: readonly CompiledZeroPiiClaim[];
}

const MAX_INCOME_AGE_DAYS = 90;
const CLAIM_VALIDITY_DAYS = 180;

const PAY_FREQUENCY_MULTIPLIERS: Readonly<Record<string, number>> = {
  WEEKLY: 52,
  BIWEEKLY: 26,
  SEMI_MONTHLY: 24,
  MONTHLY: 12,
};

function daysBetween(olderIso: string, newerIso: string): number {
  const older = Date.parse(olderIso);
  const newer = Date.parse(newerIso);
  if (!Number.isFinite(older) || !Number.isFinite(newer)) return Number.POSITIVE_INFINITY;
  return (newer - older) / (24 * 60 * 60 * 1000);
}

function classifyLiquidAssetBand(totalLiquidUsd: number | null): string {
  if (totalLiquidUsd === null || !Number.isFinite(totalLiquidUsd)) return 'unverified';
  const safe = Math.max(0, totalLiquidUsd);
  if (safe <= 2_000) return '<= $2,000 liquid assets';
  if (safe <= 5_000) return '<= $5,000 liquid assets';
  if (safe <= 10_000) return '<= $10,000 liquid assets';
  return '> $10,000 liquid assets';
}

function extractGrossPayrollAnnualCents(
  payload: PlaidPayrollIncomePayload | null | undefined,
  nowIso: string,
): number | null {
  if (!payload?.items?.length) return null;
  let totalAnnualUsd = 0;
  let foundFreshStub = false;

  for (const item of payload.items) {
    for (const payroll of item.payroll_income ?? []) {
      const stubs = payroll.pay_stubs ?? [];
      const freshStubs = stubs.filter((s) => {
        const payDate = s.pay_period_details?.pay_date;
        return typeof payDate === 'string' && daysBetween(payDate, nowIso) <= MAX_INCOME_AGE_DAYS;
      });
      if (freshStubs.length === 0) continue;

      const latest = freshStubs[0];
      const gross =
        latest.pay_period_details?.gross_earnings ?? latest.earnings?.total?.current_amount ?? null;
      if (typeof gross !== 'number' || !Number.isFinite(gross) || gross < 0) continue;

      const freqKey = (latest.pay_period_details?.pay_frequency ?? 'BIWEEKLY').toUpperCase();
      const multiplier = PAY_FREQUENCY_MULTIPLIERS[freqKey] ?? 26;
      totalAnnualUsd += gross * multiplier;
      foundFreshStub = true;
    }
  }

  return foundFreshStub ? Math.round(totalAnnualUsd * 100) : null;
}

function extractBankIncomeAnnualCents(
  payload: PlaidBankIncomePayload | null | undefined,
  nowIso: string,
): number | null {
  if (!payload?.bank_income?.length) return null;
  let totalMonthlyUsd = 0;
  let foundValidSource = false;

  for (const report of payload.bank_income) {
    for (const item of report.items ?? []) {
      for (const src of item.bank_income_sources ?? []) {
        const category = (src.income_category ?? '').toUpperCase();
        // Exclude internal transfers / refunds so transfers never inflate eligibility income.
        if (category === 'TRANSFER' || category === 'REFUND' || category === 'OTHER_TRANSFER') {
          continue;
        }
        if (src.end_date && daysBetween(src.end_date, nowIso) > MAX_INCOME_AGE_DAYS) {
          continue;
        }
        // Prefer forecasted monthly income so recent layoffs are reflected honestly.
        const monthly =
          typeof src.forecasted_average_monthly_income === 'number' &&
          Number.isFinite(src.forecasted_average_monthly_income)
            ? src.forecasted_average_monthly_income
            : typeof src.historical_average_monthly_income === 'number' &&
                Number.isFinite(src.historical_average_monthly_income)
              ? src.historical_average_monthly_income
              : null;

        if (monthly === null || monthly < 0) continue;
        totalMonthlyUsd += monthly;
        foundValidSource = true;
      }
    }
  }

  return foundValidSource ? Math.round(totalMonthlyUsd * 12 * 100) : null;
}

function extractStateZip(payload: PlaidIdentityPayload | null | undefined): string | null {
  for (const account of payload?.accounts ?? []) {
    for (const owner of account.owners ?? []) {
      const addresses = owner.addresses ?? [];
      const primary = addresses.find((a) => a.primary) ?? addresses[0];
      const state = (primary?.data?.region ?? '').trim().toUpperCase().slice(0, 2);
      const zip = (primary?.data?.postal_code ?? '').replace(/[^0-9]/g, '').slice(0, 5);
      if (state.length === 2 && zip.length === 5) {
        return `${state} ${zip}`;
      }
    }
  }
  return null;
}

function extractLiquidAssetsUsd(payload: PlaidBalancesPayload | null | undefined): number | null {
  if (!payload?.accounts?.length) return null;
  let totalUsd = 0;
  let foundDepository = false;

  for (const acc of payload.accounts) {
    const type = (acc.type ?? '').toLowerCase();
    const subtype = (acc.subtype ?? '').toLowerCase();
    if (type !== 'depository' && subtype !== 'checking' && subtype !== 'savings') continue;
    const bal = acc.balances?.available ?? acc.balances?.current ?? null;
    if (typeof bal !== 'number' || !Number.isFinite(bal)) continue;
    totalUsd += Math.max(0, bal);
    foundDepository = true;
  }

  return foundDepository ? totalUsd : null;
}

export async function evaluatePlaidEligibility(
  input: PlaidEvaluationInput,
  signingSecret: string,
  nowIso: string = new Date().toISOString(),
): Promise<PlaidEvaluationVerdict> {
  const safeHousehold = Math.max(
    1,
    Math.min(20, Math.trunc(input.householdAttestation.householdSize)),
  );
  const householdAttestationHash = await sha256Hex(
    `${safeHousehold}|${input.householdAttestation.attestedAtIso}|${input.householdAttestation.attestationStatement}`,
  );

  const payrollCents = extractGrossPayrollAnnualCents(input.payrollIncome, nowIso);
  const bankCents =
    payrollCents === null ? extractBankIncomeAnnualCents(input.bankIncome, nowIso) : null;
  const resolvedIncomeCents = payrollCents ?? bankCents;
  const incomeBasis =
    payrollCents !== null
      ? 'gross_payroll'
      : bankCents !== null
        ? 'bank_income_forecast'
        : 'unavailable';

  const assetBand = classifyLiquidAssetBand(extractLiquidAssetsUsd(input.balances));

  // Fail closed: null or stale income MUST NEVER coerce to $0 / <= 100% FPL.
  if (resolvedIncomeCents === null) {
    return {
      status: 'insufficient_data',
      reason: 'No fresh verified payroll or bank income stream found within the last 90 days.',
      ruleProvenance: {
        fplYear: 2026,
        incomeBasis: 'unavailable',
        maxAgeDays: MAX_INCOME_AGE_DAYS,
        assetBand,
        householdAttestationHash,
      },
      claims: [],
    };
  }

  const stateZip = extractStateZip(input.identity);
  const fplBand = classifyIncomeFplBand(resolvedIncomeCents, safeHousehold);
  const expiresAtIso = new Date(
    Date.parse(nowIso) + CLAIM_VALIDITY_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const rawClaims: Array<{
    claimType: CompiledZeroPiiClaim['claimType'];
    claimValue: string;
  }> = [
    { claimType: 'income_fpl_band', claimValue: fplBand },
    {
      claimType: 'household_size',
      claimValue: `${safeHousehold} person household (attested)`,
    },
  ];
  if (stateZip) {
    rawClaims.push({ claimType: 'residency_state_zip', claimValue: stateZip });
  }

  const claims: CompiledZeroPiiClaim[] = [];
  for (const item of rawClaims) {
    const provenancePayload = [
      item.claimType,
      item.claimValue,
      'plaid_income',
      incomeBasis,
      assetBand,
      householdAttestationHash,
      input.referenceId,
      nowIso,
      expiresAtIso,
    ].join('|');
    const provenanceReceiptHash = await sha256Hex(provenancePayload);
    const signatureHex = await hmacSha256Hex(
      signingSecret,
      `${provenancePayload}|${provenanceReceiptHash}`,
    );
    claims.push({
      claimType: item.claimType,
      claimValue: item.claimValue,
      sourceProvider: 'plaid_income',
      provenanceReceiptHash,
      signatureHex,
      zeroPiiAttestation: true,
      verifiedAtIso: nowIso,
      expiresAtIso,
    });
  }

  return {
    status: 'verified',
    ruleProvenance: {
      fplYear: 2026,
      incomeBasis,
      maxAgeDays: MAX_INCOME_AGE_DAYS,
      assetBand,
      householdAttestationHash,
    },
    claims,
  };
}
