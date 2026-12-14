/**
 * Domain types, FPL classification, and local wallet storage helpers for
 * Mind Light's "Verify Once, Apply Everywhere" Phil + Phone Approval Link flow.
 * Zero `any`, zero em dashes.
 */

export type EligibilitySourceProvider =
  'argyle_payroll' | 'pinwheel_payroll' | 'plaid_income' | 'persona_residency' | 'sandbox_demo';

export type EligibilityClaimType =
  'income_fpl_band' | 'residency_state_zip' | 'household_size' | 'employment_active';

export type EligibilityTriggerMode = 'beneficiary_phil' | 'nonprofit_phil';

export interface EligibilityVerificationSession {
  readonly id: string;
  readonly approvalToken: string;
  readonly approvalUrl: string;
  readonly programLabel: string;
  readonly organizationName: string;
  readonly triggerMode: EligibilityTriggerMode;
  readonly deliveryChannel: 'sms' | 'imessage' | 'link_preview';
  readonly phoneLast4: string | null;
  readonly requestedClaims: readonly EligibilityClaimType[];
  readonly status: 'pending_phone' | 'consented' | 'verified' | 'expired' | 'revoked';
  readonly expiresAtIso: string;
  readonly createdAtIso: string;
  readonly smsDispatched: boolean;
}

export interface VerifiedEligibilityClaim {
  readonly id: string;
  readonly sessionId: string;
  readonly claimType: EligibilityClaimType;
  readonly claimValue: string;
  readonly sourceProvider: EligibilitySourceProvider;
  readonly sourceLabel: string;
  readonly provenanceReceiptHash: string;
  readonly zeroPiiAttestation: true;
  readonly verifiedAtIso: string;
  readonly expiresAtIso: string;
  readonly revokedAtIso: string | null;
}

export interface BeneficiaryConsentGrant {
  readonly id: string;
  readonly claimId: string;
  readonly recipientNonprofitName: string;
  readonly programLabel: string;
  readonly grantedVia: 'phone_approval_link' | 'beneficiary_phil' | 'mcp_agent_consented';
  readonly receiptHash: string;
  readonly status: 'active' | 'revoked' | 'expired';
  readonly grantedAtIso: string;
  readonly expiresAtIso: string;
}

export interface CreatePhoneVerificationInput {
  readonly scopeId: string;
  readonly programLabel: string;
  readonly organizationName: string;
  readonly triggerMode: EligibilityTriggerMode;
  readonly phoneNumber?: string;
  readonly beneficiaryPrincipalId?: string;
  readonly requestingNonprofitId?: string;
  readonly requestedClaims?: readonly EligibilityClaimType[];
}

export interface CompletePhoneVerificationInput {
  readonly token: string;
  readonly sourceProvider: EligibilitySourceProvider;
  readonly annualIncomeUsd: number;
  readonly householdSize: number;
  readonly stateCode: string;
  readonly zipCode: string;
  readonly shareImmediately: boolean;
}

export interface BeneficiaryVerificationWalletState {
  readonly sessions: readonly EligibilityVerificationSession[];
  readonly claims: readonly VerifiedEligibilityClaim[];
  readonly grants: readonly BeneficiaryConsentGrant[];
}

export const STORAGE_PREFIX = 'ml_eligibility_verify_v1:';
export const TOKEN_STORAGE_PREFIX = 'ml_eligibility_token_v1:';
const FPL_2026_BASE_USD = 15_650;
const FPL_2026_INCREMENT_USD = 5_500;
export const CLAIM_VALIDITY_DAYS = 180;

export const ELIGIBILITY_SOURCE_LABELS: Readonly<Record<EligibilitySourceProvider, string>> = {
  argyle_payroll: 'Argyle Payroll Direct',
  pinwheel_payroll: 'Pinwheel Payroll Direct',
  plaid_income: 'Plaid Bank & Income',
  persona_residency: 'Persona ID & Residency',
  sandbox_demo: 'Mind Light Verified Sandbox',
};

export function classifyIncomeFplBandUsd(annualIncomeUsd: number, householdSize: number): string {
  const safeIncome = Math.max(0, Math.round(annualIncomeUsd));
  const safeSize = Math.max(1, Math.min(20, Math.trunc(householdSize)));
  const fpl = FPL_2026_BASE_USD + (safeSize - 1) * FPL_2026_INCREMENT_USD;
  const pct = (safeIncome / fpl) * 100;
  if (pct <= 100) return '<= 100% FPL';
  if (pct <= 138) return '<= 138% FPL';
  if (pct <= 200) return '<= 200% FPL';
  if (pct <= 300) return '<= 300% FPL';
  return '> 300% FPL';
}

export function buildPhoneApprovalUrl(token: string, origin?: string): string {
  const resolvedOrigin =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mindlight.studio');
  return `${resolvedOrigin.replace(/\/$/, '')}/verify/eligibility/${encodeURIComponent(token)}`;
}

export function makeShortDigest(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function generateLocalToken(): string {
  const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `mlv_${rand}`;
}

export function readStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private browsing mode: ignore safely.
  }
}

export function loadBeneficiaryVerificationWallet(
  scopeId: string,
): BeneficiaryVerificationWalletState {
  const stored = readStorageJson<BeneficiaryVerificationWalletState>(`${STORAGE_PREFIX}${scopeId}`);
  return stored ?? { sessions: [], claims: [], grants: [] };
}

export function saveBeneficiaryVerificationWallet(
  scopeId: string,
  state: BeneficiaryVerificationWalletState,
): void {
  writeStorageJson(`${STORAGE_PREFIX}${scopeId}`, state);
}
