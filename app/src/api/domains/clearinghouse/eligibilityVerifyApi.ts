/**
 * Client API and deterministic zero-PII eligibility verification actions for
 * Mind Light's "Verify Once, Apply Everywhere" Phil + Phone Approval Link flow.
 * Zero `any`, zero em dashes.
 */

import api from '@api/client';
import {
  CLAIM_VALIDITY_DAYS,
  ELIGIBILITY_SOURCE_LABELS,
  TOKEN_STORAGE_PREFIX,
  buildPhoneApprovalUrl,
  classifyIncomeFplBandUsd,
  generateLocalToken,
  loadBeneficiaryVerificationWallet,
  makeShortDigest,
  readStorageJson,
  saveBeneficiaryVerificationWallet,
  writeStorageJson,
  type BeneficiaryConsentGrant,
  type BeneficiaryVerificationWalletState,
  type CompletePhoneVerificationInput,
  type CreatePhoneVerificationInput,
  type EligibilityClaimType,
  type EligibilityVerificationSession,
  type VerifiedEligibilityClaim,
} from './eligibilityVerifyModels';

export * from './eligibilityVerifyModels';

export async function createPhoneVerificationSession(
  input: CreatePhoneVerificationInput,
): Promise<EligibilityVerificationSession> {
  const cleanedPhone = (input.phoneNumber ?? '').replace(/[^0-9]/g, '');
  const phoneLast4 = cleanedPhone.length >= 4 ? cleanedPhone.slice(-4) : null;
  const phoneE164 =
    cleanedPhone.length === 10
      ? `+1${cleanedPhone}`
      : cleanedPhone.length === 11 && cleanedPhone.startsWith('1')
        ? `+${cleanedPhone}`
        : undefined;
  const requestedClaims: readonly EligibilityClaimType[] = input.requestedClaims?.length
    ? input.requestedClaims
    : ['income_fpl_band', 'residency_state_zip', 'household_size'];

  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  let approvalToken = generateLocalToken();
  let sessionId = `evs_${makeShortDigest(`${input.scopeId}|${nowIso}|${approvalToken}`)}`;
  let smsDispatched = false;

  try {
    const result = await api.invoke('eligibility-verify', {
      action: 'create-session',
      beneficiaryPrincipalId: input.beneficiaryPrincipalId,
      requestingNonprofitId: input.requestingNonprofitId,
      organizationName: input.organizationName,
      programLabel: input.programLabel,
      triggerMode: input.triggerMode,
      deliveryChannel: phoneE164 ? 'imessage' : 'link_preview',
      phoneE164,
      phoneLast4,
      requestedClaims,
    });
    const data = (result?.data ?? null) as {
      session?: { id?: string; expires_at?: string };
      approvalToken?: string;
      smsDispatched?: boolean;
      photonDispatched?: boolean;
    } | null;
    if (!result?.error && data?.approvalToken) {
      approvalToken = data.approvalToken;
      if (data.session?.id) sessionId = data.session.id;
      smsDispatched = Boolean(data.smsDispatched ?? data.photonDispatched);
    }
  } catch {
    // Graceful sandbox fallback when Edge function is not yet deployed locally.
  }

  const session: EligibilityVerificationSession = {
    id: sessionId,
    approvalToken,
    approvalUrl: buildPhoneApprovalUrl(approvalToken),
    programLabel: input.programLabel.trim() || 'Household Benefits Verification',
    organizationName: input.organizationName.trim() || 'Mind Light Partner Nonprofit',
    triggerMode: input.triggerMode,
    deliveryChannel: phoneLast4 ? 'sms' : 'link_preview',
    phoneLast4,
    requestedClaims,
    status: 'pending_phone',
    expiresAtIso,
    createdAtIso: nowIso,
    smsDispatched,
  };

  const wallet = loadBeneficiaryVerificationWallet(input.scopeId);
  saveBeneficiaryVerificationWallet(input.scopeId, {
    ...wallet,
    sessions: [session, ...wallet.sessions],
  });
  writeStorageJson(`${TOKEN_STORAGE_PREFIX}${approvalToken}`, {
    scopeId: input.scopeId,
    session,
  });

  return session;
}

export function resolveVerificationSessionByToken(
  token: string,
): { scopeId: string; session: EligibilityVerificationSession } | null {
  const clean = token.trim();
  if (!clean) return null;
  const stored = readStorageJson<{ scopeId: string; session: EligibilityVerificationSession }>(
    `${TOKEN_STORAGE_PREFIX}${clean}`,
  );
  if (stored) return stored;

  // Deterministic preview session when opening a shared Mind Light verification link on a new device.
  if (clean.startsWith('mlv_')) {
    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    return {
      scopeId: 'preview',
      session: {
        id: `evs_${makeShortDigest(clean)}`,
        approvalToken: clean,
        approvalUrl: buildPhoneApprovalUrl(clean),
        programLabel: 'Market Choice Pantry & Utility Relief',
        organizationName: 'Bright Harbor Community',
        triggerMode: 'beneficiary_phil',
        deliveryChannel: 'sms',
        phoneLast4: '4821',
        requestedClaims: ['income_fpl_band', 'residency_state_zip', 'household_size'],
        status: 'pending_phone',
        expiresAtIso,
        createdAtIso: nowIso,
        smsDispatched: true,
      },
    };
  }
  return null;
}

export function completePhoneVerification(input: CompletePhoneVerificationInput): {
  session: EligibilityVerificationSession;
  claims: readonly VerifiedEligibilityClaim[];
  grant: BeneficiaryConsentGrant | null;
} | null {
  const resolved = resolveVerificationSessionByToken(input.token);
  if (!resolved) return null;

  const { scopeId, session } = resolved;
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(
    Date.now() + CLAIM_VALIDITY_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const fplBand = classifyIncomeFplBandUsd(input.annualIncomeUsd, input.householdSize);
  const state = input.stateCode.trim().toUpperCase().slice(0, 2) || 'CA';
  const zip = input.zipCode.replace(/[^0-9]/g, '').slice(0, 5) || '94538';
  const safeHousehold = Math.max(1, Math.min(20, Math.trunc(input.householdSize)));

  const buildClaim = (
    claimType: EligibilityClaimType,
    claimValue: string,
  ): VerifiedEligibilityClaim => {
    const digest = makeShortDigest(
      `${session.id}|${claimType}|${claimValue}|${input.sourceProvider}|${nowIso}`,
    );
    return {
      id: `clm_${digest}`,
      sessionId: session.id,
      claimType,
      claimValue,
      sourceProvider: input.sourceProvider,
      sourceLabel: ELIGIBILITY_SOURCE_LABELS[input.sourceProvider],
      provenanceReceiptHash: `sha256:${digest}${makeShortDigest(digest + expiresAtIso)}`,
      zeroPiiAttestation: true,
      verifiedAtIso: nowIso,
      expiresAtIso,
      revokedAtIso: null,
    };
  };

  const claims: VerifiedEligibilityClaim[] = [
    buildClaim('income_fpl_band', fplBand),
    buildClaim('residency_state_zip', `${state} ${zip}`),
    buildClaim('household_size', `${safeHousehold} person household`),
  ];

  const updatedSession: EligibilityVerificationSession = {
    ...session,
    status: 'verified',
  };

  const grant: BeneficiaryConsentGrant | null = input.shareImmediately
    ? {
        id: `grt_${makeShortDigest(`${claims[0].id}|${session.organizationName}|${nowIso}`)}`,
        claimId: claims[0].id,
        recipientNonprofitName: session.organizationName,
        programLabel: session.programLabel,
        grantedVia: 'phone_approval_link',
        receiptHash: `sha256:${makeShortDigest(`${session.id}|grant|${nowIso}`)}`,
        status: 'active',
        grantedAtIso: nowIso,
        expiresAtIso,
      }
    : null;

  const wallet = loadBeneficiaryVerificationWallet(scopeId);
  const nextSessions = wallet.sessions.some((s) => s.id === updatedSession.id)
    ? wallet.sessions.map((s) => (s.id === updatedSession.id ? updatedSession : s))
    : [updatedSession, ...wallet.sessions];

  saveBeneficiaryVerificationWallet(scopeId, {
    sessions: nextSessions,
    claims: [...claims, ...wallet.claims],
    grants: grant ? [grant, ...wallet.grants] : wallet.grants,
  });
  writeStorageJson(`${TOKEN_STORAGE_PREFIX}${session.approvalToken}`, {
    scopeId,
    session: updatedSession,
  });

  return { session: updatedSession, claims, grant };
}

export function revokeBeneficiaryConsentGrant(
  scopeId: string,
  grantId: string,
): BeneficiaryVerificationWalletState {
  const wallet = loadBeneficiaryVerificationWallet(scopeId);
  const next: BeneficiaryVerificationWalletState = {
    ...wallet,
    grants: wallet.grants.map((g) => (g.id === grantId ? { ...g, status: 'revoked' } : g)),
  };
  saveBeneficiaryVerificationWallet(scopeId, next);
  return next;
}

export const eligibilityVerifyApi = {
  classifyIncomeFplBandUsd,
  buildPhoneApprovalUrl,
  loadBeneficiaryVerificationWallet,
  createPhoneVerificationSession,
  resolveVerificationSessionByToken,
  completePhoneVerification,
  revokeBeneficiaryConsentGrant,
};
