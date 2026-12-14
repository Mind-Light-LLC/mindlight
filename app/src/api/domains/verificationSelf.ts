import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SELF-VERIFICATION DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The writes behind the workspace Verification tab: per-user phone verification
 * (SMS one-time code via Twilio Verify) and one-click organization verification
 * (IRS 501(c)(3) records check). Both route to service-role Edge functions that
 * own the actual state transition; the browser never writes these fields
 * directly. Billing tier and partnership state are never inputs here.
 */
export const verificationSelfApi = {
  /** Send a one-time SMS code to the given phone for the current user. */
  sendPhoneCode: (params: { phone: string }) =>
    api.invoke('verify-phone', { action: 'send', ...params }),

  /** Check a one-time SMS code; on success the Edge writes phone_verified_at. */
  checkPhoneCode: (params: { phone: string; code: string }) =>
    api.invoke('verify-phone', { action: 'check', ...params }),

  /**
   * Put the number the person just signed in with on Phil's text line, with no
   * second code: the sign-in already proved they hold it. This payload carries
   * no phone on purpose. The Edge reads the number off the caller's verified
   * session and refuses anyone who did not sign in with a confirmed phone, so
   * the browser cannot name a number it has not proven.
   */
  linkSessionPhone: () => api.invoke('verify-phone', { action: 'link-session' }),

  /**
   * One-click organization verification. The Edge checks the org's normalized
   * EIN against the ingested IRS deductibility and revocation records and, on a
   * clean match, advances the org's verification_status.
   */
  verifyOrganization: (params: { nonprofitId: string }) =>
    api.invoke('verify-organization', { action: 'verify', ...params }),

  /**
   * Owner door, leg 1. Mails a one-time code to the address the ORGANIZATION
   * publishes (`nonprofits.contact_email`), never to one the caller supplies:
   * this payload carries no destination on purpose. The Edge requires the
   * caller to already hold an active `nonprofit_team` row on the org, and
   * answers `{ success: false, code, message }` for cooldown (60 s per
   * org+user), a missing published address, or a failed send. On success it
   * returns `sentTo` (masked) and `expiresAt` (15 min).
   */
  startAffiliationVerification: (params: { nonprofitId: string }) =>
    api.invoke('nonprofit-api', { action: 'start-affiliation-verification', ...params }),

  /**
   * Owner door, leg 2. Checks the six-digit code (5 attempts per challenge,
   * then it is spent) and, on a match, promotes the caller from Tier 0 to
   * owner: `nonprofits.owner_id`, an active `nonprofit_admins` row, and a
   * leadership `nonprofit_team` role, through the same writer the verified
   * signup path uses. Refuses with `already_claimed` when another active
   * administrator exists, before the code is consumed.
   */
  confirmAffiliationVerification: (params: { nonprofitId: string; code: string }) =>
    api.invoke('nonprofit-api', { action: 'confirm-affiliation-verification', ...params }),
};
