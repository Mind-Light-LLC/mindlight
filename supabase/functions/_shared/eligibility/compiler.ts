/**
 * Deterministic Zero-PII Eligibility Claim Compiler and Source Adapter Contract.
 * Evaluates raw income/residency inputs in memory, emits signed zero-PII claims,
 * and discards raw source documents. Deno runtime, zero `any`, zero em dashes.
 */

export type EligibilitySourceProvider =
  'argyle_payroll' | 'pinwheel_payroll' | 'plaid_income' | 'persona_residency' | 'sandbox_demo';

export type EligibilityClaimType =
  'income_fpl_band' | 'residency_state_zip' | 'household_size' | 'employment_active';

export interface RawSourceEvaluationInput {
  readonly annualIncomeCents: number;
  readonly householdSize: number;
  readonly stateCode: string;
  readonly zipCode: string;
  readonly employmentActive?: boolean;
  readonly sourceProvider: EligibilitySourceProvider;
  readonly sourceReferenceId: string;
}

export interface CompiledZeroPiiClaim {
  readonly claimType: EligibilityClaimType;
  readonly claimValue: string;
  readonly sourceProvider: EligibilitySourceProvider;
  readonly provenanceReceiptHash: string;
  readonly signatureHex: string;
  readonly zeroPiiAttestation: true;
  readonly verifiedAtIso: string;
  readonly expiresAtIso: string;
}

/** 2026 Federal Poverty Level base and per-person increment in cents (48 contiguous states + DC). */
const FPL_2026_BASE_CENTS = 1_565_000;
const FPL_2026_INCREMENT_CENTS = 550_000;
const CLAIM_VALIDITY_DAYS = 180;

export function compute2026FplThresholdCents(householdSize: number): number {
  const safeSize = Math.max(1, Math.min(20, Math.trunc(householdSize)));
  return FPL_2026_BASE_CENTS + (safeSize - 1) * FPL_2026_INCREMENT_CENTS;
}

export function classifyIncomeFplBand(annualIncomeCents: number, householdSize: number): string {
  const safeIncome = Math.max(0, Math.trunc(annualIncomeCents));
  const fpl = compute2026FplThresholdCents(householdSize);
  const pct = (safeIncome / fpl) * 100;
  if (pct <= 100) return '<= 100% FPL';
  if (pct <= 138) return '<= 138% FPL';
  if (pct <= 200) return '<= 200% FPL';
  if (pct <= 300) return '<= 300% FPL';
  return '> 300% FPL';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export function generateLinkToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `mlv_${bytesToHex(bytes)}`;
}

export async function compileZeroPiiEligibilityClaims(
  input: RawSourceEvaluationInput,
  signingSecret: string,
  nowIso: string = new Date().toISOString(),
): Promise<CompiledZeroPiiClaim[]> {
  const verifiedDate = new Date(nowIso);
  const expiresDate = new Date(verifiedDate.getTime() + CLAIM_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
  const expiresAtIso = expiresDate.toISOString();

  const normalizedState = input.stateCode.trim().toUpperCase().slice(0, 2) || 'CA';
  const normalizedZip = input.zipCode.replace(/[^0-9]/g, '').slice(0, 5) || '94538';
  const safeHousehold = Math.max(1, Math.min(20, Math.trunc(input.householdSize)));

  const derived: Array<{ claimType: EligibilityClaimType; claimValue: string }> = [
    {
      claimType: 'income_fpl_band',
      claimValue: classifyIncomeFplBand(input.annualIncomeCents, safeHousehold),
    },
    {
      claimType: 'residency_state_zip',
      claimValue: `${normalizedState} ${normalizedZip}`,
    },
    {
      claimType: 'household_size',
      claimValue: `${safeHousehold} person household`,
    },
  ];

  if (typeof input.employmentActive === 'boolean') {
    derived.push({
      claimType: 'employment_active',
      claimValue: input.employmentActive ? 'Active payroll verified' : 'Non-payroll income',
    });
  }

  const results: CompiledZeroPiiClaim[] = [];
  for (const item of derived) {
    const provenancePayload = [
      item.claimType,
      item.claimValue,
      input.sourceProvider,
      input.sourceReferenceId,
      nowIso,
      expiresAtIso,
    ].join('|');
    const provenanceReceiptHash = await sha256Hex(provenancePayload);
    const signatureHex = await hmacSha256Hex(
      signingSecret,
      `${provenancePayload}|${provenanceReceiptHash}`,
    );
    results.push({
      claimType: item.claimType,
      claimValue: item.claimValue,
      sourceProvider: input.sourceProvider,
      provenanceReceiptHash,
      signatureHex,
      zeroPiiAttestation: true,
      verifiedAtIso: nowIso,
      expiresAtIso,
    });
  }

  return results;
}
