import { buildCorporatePricingView, buildFoundationPricingView } from './pricingInstitutionalPlans';
import type { AudienceRoleKey } from './positionPersonasData';

export type PricingAudienceKey = 'nonprofit' | 'foundation' | 'corporate' | 'community';

export interface PricingAudienceTabSpec {
  key: PricingAudienceKey;
  label: string;
  accent: string;
}

export const PRICING_AUDIENCE_TABS: ReadonlyArray<PricingAudienceTabSpec> = [
  { key: 'nonprofit', label: 'Nonprofits', accent: '#c59b27' },
  { key: 'foundation', label: 'Foundations', accent: '#7c3aed' },
  { key: 'corporate', label: 'Corporate', accent: '#ea580c' },
  { key: 'community', label: 'Donors, Volunteers & Beneficiaries', accent: '#0d9488' },
];

export interface PricingPlanCardSpec {
  name: string;
  popular: boolean;
  price: string;
  unit: string;
  note: string;
  desc: string;
  features: string[];
  roleHighlights?: ReadonlyArray<{ role: string; summary: string }>;
  cta: string;
  action: 'scroll' | 'schedule';
  highlighted: boolean;
  warmBg: boolean;
}

export interface AudiencePricingViewSpec {
  audience: PricingAudienceKey;
  eyebrow: string;
  headline: string;
  subtitle: string;
  bannerNote?: string;
  supportsBillingToggle: boolean;
  layout: 'four' | 'three' | 'single';
  plans: PricingPlanCardSpec[];
  footerNote: string;
}

export function roleToPricingAudience(
  role: AudienceRoleKey | null | undefined,
): PricingAudienceKey {
  if (!role || role === 'staff' || role === 'board') return 'nonprofit';
  if (role === 'foundations') return 'foundation';
  if (role === 'corporate') return 'corporate';
  return 'community';
}

export function pricingAudienceToRole(
  audience: PricingAudienceKey,
  currentRole?: AudienceRoleKey | null,
): AudienceRoleKey {
  if (audience === 'nonprofit') return currentRole === 'board' ? 'board' : 'staff';
  if (audience === 'foundation') return 'foundations';
  if (audience === 'corporate') return 'corporate';
  return currentRole === 'beneficiaries' ? 'beneficiaries' : 'donors_volunteers';
}

export function buildPricingPlans(
  annual: boolean,
  audience: PricingAudienceKey = 'nonprofit',
): PricingPlanCardSpec[] {
  return buildAudiencePricingView(audience, annual).plans;
}

export function buildAudiencePricingView(
  audience: PricingAudienceKey,
  annual: boolean,
  activeRole?: AudienceRoleKey | null,
): AudiencePricingViewSpec {
  if (audience === 'foundation') return buildFoundationPricingView(annual);
  if (audience === 'corporate') return buildCorporatePricingView(annual);

  if (audience === 'community') {
    return {
      audience: 'community',
      eyebrow: 'Pricing · Donors, Volunteers & Beneficiaries',
      headline: 'Free forever for every donor, volunteer, and beneficiary.',
      subtitle:
        'Supporting a nonprofit, showing up for a shift, or accessing community benefits never costs a cent. Message Phil on iMessage, voice, or web for $0 forever.',
      supportsBillingToggle: false,
      layout: 'single',
      plans: [
        {
          name: 'Free Forever',
          popular: true,
          price: '$0',
          unit: '/forever',
          note: 'No credit card · Always free',
          desc: 'Phil on iMessage, voice, and web, plus Apple Wallet passes.',
          roleHighlights: [
            {
              role: 'Donors',
              summary: 'Instant 501(c)(3) receipts, employer matches, and cited impact updates.',
            },
            {
              role: 'Volunteers',
              summary: 'Claim shifts by text, Apple Wallet passes, and verified hours.',
            },
            {
              role: 'Beneficiaries',
              summary: 'Private pantry pickups, program schedules, and Apple Wallet passes.',
            },
          ],
          features: [
            'Phil on iMessage, live voice, and web',
            'Apple Wallet passes for shifts and benefits',
            'Consolidated 501(c)(3) receipts & hours',
            'Private records protected by row-level security',
          ],
          cta: 'Get started for free',
          action: 'scroll',
          highlighted: true,
          warmBg: true,
        },
      ],
      footerNote:
        'Mind Light is funded by organizations, foundations, and corporate partners. Donors, volunteers, and beneficiaries never pay to use Phil, claim shifts, donate, or access benefits.',
    };
  }

  return {
    audience: 'nonprofit',
    eyebrow: activeRole === 'board' ? 'Pricing · Nonprofits & Board' : 'Pricing · Nonprofits',
    headline: 'One flat plan for your whole organization.',
    subtitle:
      'Every plan includes all staff, board members, and volunteers with zero per-seat fees. Plans separate only on shared monthly Phil capacity, autonomy level, and custom rollout.',
    bannerNote:
      activeRole === 'board'
        ? 'Board member seats and fiduciary rooms are included free on every nonprofit organization plan with zero per-seat fees.'
        : undefined,
    supportsBillingToggle: true,
    layout: 'four',
    plans: [
      {
        name: 'Standard',
        popular: false,
        price: '$0',
        unit: '/forever',
        note: 'Usually best for 1–3 staff & founders',
        desc: 'Your workspace, grant and donor tracking, and Phil with starter monthly capacity.',
        features: [
          'Default workspace cards & Phil in Suggest mode',
          'Grant discovery, deadlines & Suggest-mode drafting',
          'Donor management & spreadsheet imports',
          'Up to 3 programs & 3 campaigns',
          'All staff, board & volunteers included',
        ],
        cta: 'Get started',
        action: 'scroll',
        highlighted: false,
        warmBg: false,
      },
      {
        name: 'Plus',
        popular: true,
        price: annual ? '$42' : '$50',
        unit: '/mo',
        note: annual
          ? 'Usually best for 4–12 staff · $500/yr'
          : 'Usually best for 4–12 staff & board',
        desc: 'The full workspace for your organization with standard monthly Phil capacity.',
        features: [
          'Everything in Standard, zero per-seat fees',
          'Shared standard monthly Phil capacity',
          'Approve mode + up to 5 custom cards & shared kits',
          'Talk to Phil on iMessage & live voice',
          'Finances, Donors & Programs scoped to each role',
        ],
        cta: 'Start Plus',
        action: 'scroll',
        highlighted: true,
        warmBg: true,
      },
      {
        name: 'Pro',
        popular: false,
        price: annual ? '$208' : '$250',
        unit: '/mo',
        note: annual
          ? 'Usually best for 12–40 staff · $2,500/yr'
          : 'Usually best for 12–40 staff & chapters',
        desc: 'Expanded monthly Phil capacity and unlimited custom cards for busy grant & program teams.',
        features: [
          'Everything in Plus',
          'Expanded monthly Phil capacity',
          'Auto mode + unlimited custom cards & kit authoring',
          'Form 990 prep, audit packets & full grant reports',
          'Donor briefings & giving history analysis',
        ],
        cta: 'Start Pro',
        action: 'scroll',
        highlighted: false,
        warmBg: false,
      },
      {
        name: 'Enterprise',
        popular: false,
        price: '',
        unit: '',
        note: 'Usually best for 40+ staff & multi-chapter orgs',
        desc: 'Multi-chapter permissions, historical data migration, and tailored capacity.',
        features: [
          'Everything in Pro',
          'Dedicated monthly capacity & chapter permissions',
          'Hands-on onboarding & historical data migration',
          'Tailored approval, audit & reporting workflows',
          'Direct support & scheduled check-ins',
        ],
        cta: 'Schedule a meeting',
        action: 'schedule',
        highlighted: false,
        warmBg: true,
      },
    ],
    footerNote:
      'Opening cards, reading records, importing spreadsheets, and approving staged work never use capacity. If you reach your monthly Phil limit, your workspace keeps working normally and admins can add rollover $20, $50, or $100 packs anytime.',
  };
}
