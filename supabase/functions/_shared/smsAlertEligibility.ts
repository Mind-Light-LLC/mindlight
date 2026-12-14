// ═══════════════════════════════════════════════════════════════════════════
// SMS ALERT ELIGIBILITY — the one tier gate for outbound SMS/WhatsApp
// ═══════════════════════════════════════════════════════════════════════════
// alert-dispatcher and sms-gateway both gate on plan_type. They used to do it
// by comparing against the string literals 'pro' and 'verified' inline, which
// denied every other paid alias (verified_partner, pro_max, os, enterprise)
// with no log line, so an org could go silent and nothing would surface it.
// Eligibility lives here now: one answer, shared by both callers, and an
// unrecognized plan_type says so out loud instead of failing closed in silence.

import {
  isKnownPlanType,
  meetsPhilPlanTier,
  plansAtOrAbove,
  type PhilPlanTier,
} from './philPlanTier.ts';

const SMS_ALERT_MINIMUM_TIER: PhilPlanTier = 'pro';

/**
 * Raw plan_type values eligible for SMS alerts, for `.in()` filters that run in
 * the database and cannot call `isSmsAlertEligible` per row. Prefer the
 * predicate anywhere a single row is already in hand.
 */
export const smsAlertEligiblePlanTypes = (): string[] => plansAtOrAbove(SMS_ALERT_MINIMUM_TIER);

export interface SmsAlertEligibilityContext {
  /** Log prefix of the calling function, e.g. '[ALERT-DISPATCHER]'. */
  logPrefix: string;
  nonprofitId?: string | null;
}

export const isSmsAlertEligible = (
  planType: string | null | undefined,
  context: SmsAlertEligibilityContext,
): boolean => {
  if (!isKnownPlanType(planType)) {
    console.warn(
      `${context.logPrefix} Unrecognized plan_type ${JSON.stringify(planType)} on nonprofit ` +
        `${context.nonprofitId ?? 'unknown'}. Treating as ineligible for SMS alerts. If this is ` +
        `a real tier, add it to PLAN_TIER_ALIASES in _shared/philPlanTier.ts.`,
    );
    return false;
  }
  return meetsPhilPlanTier(planType, SMS_ALERT_MINIMUM_TIER);
};
