/**
 * What each workspace plan includes, in the words Phil may use (Edge / Deno runtime).
 *
 * WHY THIS EXISTS. Phil's snapshot carries `plan_type`, and the real limits live
 * in `src/config/tier-limits.manifest.json`, which the Edge runtime cannot import,
 * so this file restates them as CAPABILITIES and `tests/plan-entitlements.test.ts`
 * reads the manifest at test time and fails when the two disagree in either
 * direction. The same lockstep pattern as `phil-voice-token/tier.ts`.
 *
 * WHAT IT NEVER SAYS. Usage meters, turn counts, token caps, memory sizes, seat
 * numbers and model names. PRICING_MODEL.md draws that line: plan copy sells
 * capability, the numbers live only in Settings, Billing. Nothing here prints a
 * number, and the test asserts it.
 *
 * Display names follow PRODUCT_DEFINITION.md: `free` is Standard, `verified` is
 * Enterprise. Tier normalization reuses `philPlanTier.ts`, never a second alias map.
 *
 * Pure constants and pure helpers. No I/O. No `any`. No em dashes.
 */

import { isKnownPlanType, normalizePhilPlanTier, type PhilPlanTier } from './philPlanTier.ts';

/** Ladder order, lowest first. */
export const PLAN_TIERS: readonly PhilPlanTier[] = ['free', 'plus', 'pro', 'verified'];

/** The name a customer sees for each canonical tier. */
export const PLAN_DISPLAY_NAME: Readonly<Record<PhilPlanTier, string>> = {
  free: 'Standard',
  plus: 'Plus',
  pro: 'Pro',
  verified: 'Enterprise',
};

/**
 * Plan features Phil can talk about. Each one is a yes/no fact derivable from the
 * manifest (see the test for the exact derivation), so drift is mechanical.
 */
export type PlanFeature =
  | 'finance_workspace'
  | 'grant_applications'
  | 'grant_writer'
  | 'marketing_hub'
  | 'program_team_and_beneficiaries'
  | 'full_events'
  | 'phil_voice'
  | 'shared_kits'
  | 'custom_kit_authoring'
  | 'annual_return_prep'
  | 'audit_packets'
  | 'full_grant_reports'
  | 'donor_intelligence'
  | 'video_portal';

/** How Phil names each feature in a sentence. Capability words only (zero digits). */
export const PLAN_FEATURE_LABEL: Readonly<Record<PlanFeature, string>> = {
  finance_workspace: 'the Finance workspace',
  grant_applications: 'applying for grants in the workspace',
  grant_writer: 'the AI grant writer',
  marketing_hub: 'the marketing hub',
  program_team_and_beneficiaries: 'assigning team members and beneficiaries to programs',
  full_events: 'full event management',
  phil_voice: 'talking to Phil by voice',
  shared_kits: 'installing shared card kits',
  custom_kit_authoring: 'authoring custom card kits',
  annual_return_prep: 'annual tax return preparation',
  audit_packets: 'audit packet assembly',
  full_grant_reports: 'full funder grant reports',
  donor_intelligence: 'donor briefings and giving intelligence',
  video_portal: 'the video projects portal',
};

/** Stable order for every sentence this module builds. */
export const PLAN_FEATURES: readonly PlanFeature[] = [
  'finance_workspace',
  'grant_applications',
  'grant_writer',
  'marketing_hub',
  'program_team_and_beneficiaries',
  'full_events',
  'phil_voice',
  'shared_kits',
  'custom_kit_authoring',
  'annual_return_prep',
  'audit_packets',
  'full_grant_reports',
  'donor_intelligence',
  'video_portal',
];

/**
 * Lockstep copy of the manifest, as booleans. Edit the manifest first, then this,
 * then run `tests/plan-entitlements.test.ts`.
 */
export const PLAN_ENTITLEMENTS: Readonly<
  Record<PhilPlanTier, Readonly<Record<PlanFeature, boolean>>>
> = {
  free: {
    finance_workspace: false,
    grant_applications: false,
    grant_writer: false,
    marketing_hub: false,
    program_team_and_beneficiaries: false,
    full_events: false,
    phil_voice: false,
    shared_kits: false,
    custom_kit_authoring: false,
    annual_return_prep: false,
    audit_packets: false,
    full_grant_reports: false,
    donor_intelligence: false,
    video_portal: false,
  },
  plus: {
    finance_workspace: true,
    grant_applications: true,
    grant_writer: true,
    marketing_hub: true,
    program_team_and_beneficiaries: true,
    full_events: true,
    phil_voice: true,
    shared_kits: true,
    custom_kit_authoring: false,
    annual_return_prep: false,
    audit_packets: false,
    full_grant_reports: false,
    donor_intelligence: false,
    video_portal: false,
  },
  pro: {
    finance_workspace: true,
    grant_applications: true,
    grant_writer: true,
    marketing_hub: true,
    program_team_and_beneficiaries: true,
    full_events: true,
    phil_voice: true,
    shared_kits: true,
    custom_kit_authoring: true,
    annual_return_prep: true,
    audit_packets: true,
    full_grant_reports: true,
    donor_intelligence: true,
    video_portal: true,
  },
  verified: {
    finance_workspace: true,
    grant_applications: true,
    grant_writer: true,
    marketing_hub: true,
    program_team_and_beneficiaries: true,
    full_events: true,
    phil_voice: true,
    shared_kits: true,
    custom_kit_authoring: true,
    annual_return_prep: true,
    audit_packets: true,
    full_grant_reports: true,
    donor_intelligence: true,
    video_portal: true,
  },
};

/** True when the plan includes the feature. An unknown plan reads as Standard. */
export function planIncludes(planType: string | null | undefined, feature: PlanFeature): boolean {
  return PLAN_ENTITLEMENTS[normalizePhilPlanTier(planType)][feature];
}

/** The lowest tier that includes the feature, or null if none does. */
export function lowestTierWith(feature: PlanFeature): PhilPlanTier | null {
  return PLAN_TIERS.find((tier) => PLAN_ENTITLEMENTS[tier][feature]) ?? null;
}

function joinLabels(features: readonly PlanFeature[]): string {
  return features.map((feature) => PLAN_FEATURE_LABEL[feature]).join(', ');
}

/** Billing states worth telling Phil about; an active subscription says nothing. */
const NOTABLE_STATUS: Readonly<Record<string, string>> = {
  trialing: 'The workspace is on a trial.',
  past_due: 'The subscription payment is past due; an admin can fix it in Settings, Billing.',
  unpaid:
    'The subscription payment is unpaid and workspace limits have paused at Standard until an admin updates billing in Settings, Billing.',
  canceled: 'The subscription is canceled.',
};

/**
 * The ONE baseline line about the workspace's plan.
 */
export function buildPlanLine(
  planType: string | null | undefined,
  subscriptionStatus?: string | null,
): string {
  if (!isKnownPlanType(planType)) return '';
  const status = (subscriptionStatus ?? '').trim().toLowerCase();
  const effectivePlan = status === 'unpaid' || status === 'canceled' ? 'free' : planType;
  const tier = normalizePhilPlanTier(effectivePlan);
  const name = PLAN_DISPLAY_NAME[tier];
  const included = PLAN_FEATURES.filter((feature) => PLAN_ENTITLEMENTS[tier][feature]);
  const missing = PLAN_FEATURES.filter((feature) => !PLAN_ENTITLEMENTS[tier][feature]);

  const parts: string[] = [`Workspace plan: ${name}.`];
  parts.push(
    included.length > 0
      ? `It includes ${joinLabels(included)}.`
      : 'It includes the core workspace (donors, programs, grant search, Phil) and none of the paid features below.',
  );
  if (missing.length > 0) {
    const needs = missing.map((feature) => {
      const lowest = lowestTierWith(feature);
      return lowest
        ? `${PLAN_FEATURE_LABEL[feature]} (${PLAN_DISPLAY_NAME[lowest]})`
        : PLAN_FEATURE_LABEL[feature];
    });
    parts.push(`Not on this plan, with the plan that adds it: ${needs.join(', ')}.`);
  }
  if (NOTABLE_STATUS[status]) parts.push(NOTABLE_STATUS[status]);
  parts.push(
    'When a request needs a feature this plan lacks, say so plainly, name the plan that adds ' +
      'it, and say an admin can change plans in Settings, Billing. Describe plans by what they ' +
      'include; never quote usage limits, counts, or prices from memory.',
  );
  return parts.join(' ');
}

/** The sentence Phil says when a step needs a higher plan. */
export function notOnPlanSentence(required: PhilPlanTier, current: PhilPlanTier): string {
  return (
    `That needs the ${PLAN_DISPLAY_NAME[required]} plan, and this workspace is on ` +
    `${PLAN_DISPLAY_NAME[current]}. An admin can change the plan in Settings, Billing.`
  );
}
