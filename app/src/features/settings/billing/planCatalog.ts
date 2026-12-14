/**
 * Display catalog for the Settings > Billing plan cards and detail panels.
 *
 * Limit values mirror server-side enforcement, not marketing copy:
 * - Daily prompt caps + monthly token caps: resolve_nonprofit_phil_quota_params()
 * - Autonomy, custom widgets/kits, grant writes, Pro workflows, Phil memory:
 *   src/config/tier-limits.manifest.json (D-2026-12-14b)
 */

export type PlanFeature = string | { label: string; included?: boolean };

export type PlanTier = {
  id: string;
  name: string;
  price: string | number;
  priceAnnual?: string | number;
  period?: string;
  priceNote?: string;
  features?: PlanFeature[];
  cta?: string;
  popular?: boolean;
};

export type BillingInterval = 'month' | 'year';

export const PLAN_LABEL: Record<string, string> = {
  free: 'Standard',
  plus: 'Plus',
  pro: 'Pro',
  enterprise: 'Enterprise',
  pro_max: 'Pro Max',
  verified: 'Enterprise',
  verified_partner: 'Enterprise',
};

/** Per-tier accent used for art tints and current-plan chrome. */
export const TIER_COLOR: Record<string, string> = {
  free: '#64748b',
  plus: 'var(--ml-color-accent-gold, #8b6c2f)',
  pro: '#1f2937',
  enterprise: '#111827',
  pro_max: '#8B5CF6',
};

/** Soft background tint for the compact card's art block. */
export const TIER_TINT: Record<string, string> = {
  free: 'var(--ml-color-bg-surface, #f6f5f1)',
  plus: 'var(--ml-color-accent-gold-soft, rgba(139,108,47,0.1))',
  pro: 'rgba(31, 41, 55, 0.08)',
  enterprise: 'rgba(17, 24, 39, 0.08)',
  pro_max: 'rgba(139, 92, 246, 0.12)',
};

/** Map entitlement aliases onto the canonical four-card billing catalog. */
export const normalizePlanTier = (plan?: string | null): string => {
  if (!plan) return 'free';
  if (plan === 'verified' || plan === 'verified_partner') return 'enterprise';
  return plan;
};

export type PlanLimitRow = { label: string; value: string };

export const PLAN_LIMITS: Record<string, PlanLimitRow[]> = {
  free: [
    { label: 'Task autonomy', value: 'Suggest only' },
    { label: 'Custom widgets & kits', value: 'Default widgets only (0 custom)' },
    { label: 'Phil requests', value: '15 / day' },
    { label: 'Phil tokens', value: '1.5M / month (+ rollover top-up packs)' },
    { label: 'Team members', value: 'Unlimited (no per-seat fees)' },
    { label: 'Programs & campaigns', value: '3 each' },
    { label: 'AI grant writes', value: 'Suggest-mode drafting only' },
    { label: 'Pro workflows', value: 'Pro and up' },
    { label: 'Phil memory', value: '1 MiB' },
  ],
  plus: [
    { label: 'Task autonomy', value: 'Suggest + Approve' },
    { label: 'Custom widgets & kits', value: 'Up to 5 custom + shared widgets & kits' },
    { label: 'Phil requests', value: '30 / day' },
    { label: 'Phil tokens', value: '6M / month (+ rollover top-up packs)' },
    { label: 'Team members', value: 'Unlimited (no per-seat fees)' },
    { label: 'Programs & campaigns', value: 'Unlimited programs' },
    { label: 'AI grant writes', value: 'Included (uses shared Phil capacity)' },
    { label: 'Pro workflows', value: 'Pro and up' },
    { label: 'Phil memory', value: '4 MiB' },
  ],
  pro: [
    { label: 'Task autonomy', value: 'Auto + Approve' },
    { label: 'Custom widgets & kits', value: 'Unlimited custom widgets & kit authoring' },
    { label: 'Phil requests', value: '50 / day' },
    { label: 'Phil tokens', value: '12M / month (+ rollover top-up packs)' },
    { label: 'Team members', value: 'Unlimited (no per-seat fees)' },
    { label: 'Programs & campaigns', value: 'Unlimited programs' },
    { label: 'AI grant writes', value: 'Included (uses shared Phil capacity)' },
    { label: 'Pro workflows', value: '990 prep, audit packets, full reports & donor briefs' },
    { label: 'Phil memory', value: '8 MiB' },
  ],
  pro_max: [
    { label: 'Task autonomy', value: 'Auto + Approve' },
    { label: 'Custom widgets & kits', value: 'Unlimited custom widgets & kit authoring' },
    { label: 'Phil requests', value: 'Unlimited' },
    { label: 'Phil tokens', value: '60M / month' },
    { label: 'Team members', value: 'Unlimited (no per-seat fees)' },
    { label: 'Programs & campaigns', value: 'Unlimited programs' },
    { label: 'AI grant writes', value: 'Included (uses shared Phil capacity)' },
    { label: 'Pro workflows', value: '990 prep, audit packets, full reports & donor briefs' },
    { label: 'Phil memory', value: '64 MiB' },
  ],
  enterprise: [
    { label: 'Task autonomy', value: 'Custom Auto limits & multi-approver' },
    { label: 'Custom widgets & kits', value: 'Unlimited custom widgets & kit authoring' },
    { label: 'Phil requests', value: 'Custom' },
    { label: 'Phil tokens', value: 'Custom org capacity' },
    { label: 'Team members', value: 'Unlimited + multi-chapter roles' },
    { label: 'Programs & campaigns', value: 'Unlimited programs' },
    { label: 'AI grant writes', value: 'Included (custom org capacity)' },
    { label: 'Pro workflows', value: 'Included + tailored governance workflows' },
    { label: 'Phil memory', value: 'Custom' },
  ],
};

/** Chips shown on the compact card, in place of the full feature list. */
export const PLAN_TAGS: Record<string, string[]> = {
  free: ['Unlimited team members', 'Core workspace', 'Grant discovery'],
  plus: ['Unlimited team members', 'Shared kits', 'AI Grant Writer'],
  pro: ['Unlimited team members', 'Kit authoring', '990 & Donor Intelligence'],
  enterprise: ['Custom org capacity', 'Multi-chapter governance', 'Dedicated onboarding'],
  pro_max: ['Unlimited usage', 'Dedicated support', 'Legacy Pro Max'],
};

/**
 * Quota-style feature lines are dropped from the detail panel's "What's
 * included" column: the limits table beside it is the enforced source for
 * those numbers and the tier feature copy has drifted from it.
 */
const QUOTA_FEATURE =
  /phil ai assistant \(|team seats|team members included|unlimited team members/i;

export const detailFeatures = (features: PlanFeature[] = []): PlanFeature[] =>
  features.filter((f) => !QUOTA_FEATURE.test(typeof f === 'string' ? f : f.label));

export const formatPlanPrice = (
  tier: PlanTier,
  interval: BillingInterval,
): { amount: string; per: string } => {
  if (tier.id === 'free') return { amount: '$0', per: 'forever' };
  if (tier.id === 'enterprise') return { amount: 'Reach out for pricing', per: '' };
  const raw = interval === 'year' ? (tier.priceAnnual ?? tier.price) : tier.price;
  const n = Number(raw);
  if (!Number.isFinite(n)) return { amount: String(raw), per: '' };
  const amount = `$${n.toLocaleString('en-US')}`;
  return { amount, per: interval === 'year' ? '/yr (2 months free)' : '/mo' };
};
