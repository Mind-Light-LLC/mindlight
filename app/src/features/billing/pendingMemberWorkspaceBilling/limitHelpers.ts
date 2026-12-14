import { getTierLimits } from '@lib/tierLimits';

import { PENDING_AIRY, type AiryPalette } from './palette';
import { formatMax } from './formatters';

export function getEffectivePlanType(
  planType: string | null | undefined,
  trialEndsAt: string | null | undefined,
): string {
  const raw = (planType || 'free').trim() || 'free';
  const trialEnd = trialEndsAt ? new Date(trialEndsAt) : null;
  const now = new Date();
  if (trialEnd && trialEnd > now && raw === 'free') return 'pro';
  return raw;
}

/** Collapse verified-class plan labels so Enterprise vs verified does not look like a limits mismatch. */
export function limitsTierBucket(plan: string | null | undefined): string {
  const p = String(plan || 'free').toLowerCase();
  if (['verified', 'verified_partner', 'enterprise', 'os'].includes(p)) return 'verified';
  if (p === 'discovery') return 'free';
  return p;
}

export function isUnlimitedTier(plan: string): boolean {
  const t = plan.toLowerCase();
  return ['verified', 'verified_partner', 'enterprise', 'os'].includes(t);
}

export function pdfMonthlyCap(effectivePlan: string): number {
  if (isUnlimitedTier(effectivePlan)) return Infinity;
  if (effectivePlan.toLowerCase() === 'pro') return 50;
  return 10;
}

export function storageCapBytes(effectivePlan: string): number {
  return isUnlimitedTier(effectivePlan) ? 50 * 1024 ** 3 : 10 * 1024 ** 3;
}

const isInf = (n: number | undefined) =>
  n === undefined || n === null || !Number.isFinite(n) || n === Infinity;

export type PlanEntitlementRow = {
  id: string;
  label: string;
  summary?: string;
  blurb: string;
  detail?: string;
  palette: AiryPalette;
};

export function getPlanRows(effectivePlan: string): PlanEntitlementRow[] {
  const lim = getTierLimits(effectivePlan);

  const eventsInf = isInf(lim.events?.max);
  const campaignsInf = isInf(lim.campaigns?.max);
  const programsInf = isInf(lim.programs?.max);
  const teamInf = isInf(lim.team?.max);
  const philInf = isInf(lim.aiAgents?.rateLimit);
  const grantsInf = isInf(lim.grants?.maxWrites);

  return [
    {
      id: 'plan-events',
      label: 'Events',
      blurb: eventsInf
        ? 'Create and manage events your community can discover—RSVPs, schedules, and logistics in one place. On this plan there is no fixed cap on how many active events you can run at once.'
        : `Create and manage events your community can discover—RSVPs, schedules, and logistics in one place. Limit: up to ${formatMax(lim.events?.max)} active event${Number(lim.events?.max) === 1 ? '' : 's'} at a time${lim.events?.previewOnly ? ' (preview tier may limit public visibility).' : '.'}`,
      detail:
        'Cap on concurrent published or managed events. Preview tiers may limit what is visible to the public.',
      palette: PENDING_AIRY.sage,
    },
    {
      id: 'plan-campaigns',
      label: 'Campaigns',
      blurb: lim.campaigns?.canCreate
        ? campaignsInf
          ? 'Run fundraising and outreach campaigns with goals, messaging, and progress tracking. On this plan there is no fixed cap on concurrent campaigns.'
          : `Run fundraising and outreach campaigns with goals, messaging, and progress tracking. Limit: ${formatMax(lim.campaigns?.max)} active campaign${Number(lim.campaigns?.max) === 1 ? '' : 's'} at a time.`
        : 'Fundraising and outreach campaigns are not included on this tier. Upgrade to create campaigns.',
      detail:
        'Fundraising or outreach campaigns the workspace can run at the same time under this tier.',
      palette: PENDING_AIRY.sky,
    },
    {
      id: 'plan-programs',
      label: 'Programs',
      blurb: lim.programs?.canCreate
        ? programsInf
          ? 'Structure programs, outcomes, beneficiaries, and team assignments so impact is traceable. On this plan there is no fixed cap on active programs.'
          : `Structure programs, outcomes, beneficiaries, and team assignments so impact is traceable. Limit: ${formatMax(lim.programs?.max)} active program${Number(lim.programs?.max) === 1 ? '' : 's'}.`
        : 'Program workspaces, beneficiaries, and related tools are not enabled on this tier.',
      detail: lim.programs?.canCreate
        ? 'Program workspaces, beneficiaries, and related objects included in your subscription envelope.'
        : 'Program management is not enabled on this tier.',
      palette: PENDING_AIRY.mint,
    },
    {
      id: 'plan-team',
      label: 'Team seats',
      blurb: teamInf
        ? 'Invite staff and admins to collaborate with role-based access. On this plan there is no fixed cap on active team members.'
        : `Invite staff and admins to collaborate with role-based access. Limit: ${formatMax(lim.team?.max)} active seat${Number(lim.team?.max) === 1 ? '' : 's'}.`,
      detail: 'Staff and admin accounts that can be active on this workspace at once.',
      palette: PENDING_AIRY.gold,
    },
    {
      id: 'plan-phil',
      label: 'Phil AI (org)',
      blurb: philInf
        ? 'Phil is your org-wide assistant for strategy, drafts, and workspace context—usage is shared across everyone on the team. On this plan there is no fixed daily request cap at the tier level (workspace token envelopes may still apply).'
        : `Phil is your org-wide assistant for strategy, drafts, and workspace context—usage is shared across everyone on the team. Limit: ${formatMax(lim.aiAgents?.rateLimit)} assistant requests per day for the organization.`,
      detail:
        'Daily allowance for Phil assistant prompts counted at the organization level (shared across members).',
      palette: PENDING_AIRY.phil,
    },
    {
      id: 'plan-grants',
      label: 'Grant AI writes (org)',
      blurb: lim.grants?.canUseAIWriter
        ? grantsInf
          ? 'Use AI to draft and refine grant narratives; usage is pooled for the whole workspace. On this plan there is no fixed monthly write cap at the tier level.'
          : `Use AI to draft and refine grant narratives; usage is pooled for the whole workspace. Limit: ${formatMax(lim.grants?.maxWrites)} AI grant write${Number(lim.grants?.maxWrites) === 1 ? '' : 's'} per billing month.`
        : 'AI-assisted grant writing is not included on this tier.',
      detail:
        'Monthly cap on AI-assisted grant authoring or saves, pooled for the workspace under this tier.',
      palette: PENDING_AIRY.amber,
    },
    {
      id: 'plan-financials',
      label: 'Financial intelligence',
      blurb: lim.financials?.accessible
        ? 'Dashboards and donor intelligence that connect revenue, giving patterns, and financial context to decisions. Included on this plan.'
        : 'Financial dashboards and donor intelligence are not part of this tier.',
      detail: lim.financials?.accessible
        ? 'Access to financial dashboards and donor intelligence included in this plan.'
        : 'Financial intelligence modules are not part of this tier.',
      palette: PENDING_AIRY.slate,
    },
  ];
}
