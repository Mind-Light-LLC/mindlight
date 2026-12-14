import type { AudiencePricingViewSpec } from './pricingPlansData';

export function buildFoundationPricingView(annual: boolean): AudiencePricingViewSpec {
  return {
    audience: 'foundation',
    eyebrow: 'Pricing · Foundations',
    headline: 'One flat plan for your whole foundation.',
    subtitle:
      'Every program officer, grant reviewer, and trustee is included with zero per-seat fees. Start free, run your full portfolio on one $300/mo plan, or scope an Enterprise plan.',
    supportsBillingToggle: true,
    layout: 'three',
    plans: [
      {
        name: 'Standard',
        popular: false,
        price: '$0',
        unit: '/forever',
        note: 'Usually best for 1–3 officers & trustees',
        desc: 'Publish RFPs, open grantee rooms, and verify standing with starter monthly Phil capacity.',
        features: [
          'Grantee rooms & live IRS 501(c)(3) / CA AB 488 checks',
          'RFP publishing & zero-retyping grantee submissions',
          'Phil in Suggest mode with starter monthly capacity',
          'Up to 10 active grantee awards',
          'All program officers & trustees included',
        ],
        cta: 'Get started',
        action: 'scroll',
        highlighted: false,
        warmBg: false,
      },
      {
        name: 'Mind Light Foundation',
        popular: true,
        price: annual ? '$250' : '$300',
        unit: '/mo',
        note: annual
          ? 'Usually best for 4–25 officers · $3,000/yr'
          : 'Usually best for 4–25 officers & reviewers',
        desc: 'Full grantmaking workspace, cited portfolio intelligence, and Phil on web, iMessage, and voice.',
        features: [
          'Everything in Standard, zero per-seat fees',
          'Unlimited active grantee rooms & award dockets',
          'Approve & Auto modes + custom portfolio cards',
          'Talk to Phil on iMessage & live voice',
          'Cited milestone drawdowns, Form 990 & board packet briefs',
        ],
        cta: 'Start Foundation',
        action: 'scroll',
        highlighted: true,
        warmBg: true,
      },
      {
        name: 'Enterprise',
        popular: false,
        price: '',
        unit: '',
        note: 'Usually best for 25+ staff & multi-fund endowments',
        desc: 'Multi-fund endowments, historical grants migration, and tailored governance workflows.',
        features: [
          'Everything in Mind Light Foundation',
          'Multi-fund, family office & chapter permissions',
          'Hands-on historical grants & docket migration',
          'Tailored committee sign-off & audit workflows',
          'Direct support & scheduled check-ins',
        ],
        cta: 'Schedule a meeting',
        action: 'schedule',
        highlighted: false,
        warmBg: true,
      },
    ],
    footerNote:
      'Grantee submissions, standing checks, and cited reports never charge nonprofits a fee. Foundation admins can add $20, $50, or $100 Phil capacity packs anytime.',
  };
}

export function buildCorporatePricingView(annual: boolean): AudiencePricingViewSpec {
  return {
    audience: 'corporate',
    eyebrow: 'Pricing · Corporate CSR & Social Impact',
    headline: 'Flat company-wide CSR pricing with 0% match fees.',
    subtitle:
      'Every employee and CSR lead is included with zero per-seat fees and zero cut on matched gifts. Start free, run company-wide matching and shifts for $300/mo, or scope an Enterprise plan.',
    supportsBillingToggle: true,
    layout: 'three',
    plans: [
      {
        name: 'Standard',
        popular: false,
        price: '$0',
        unit: '/forever',
        note: 'Usually best for teams up to 50 employees',
        desc: 'Verify partner nonprofits, stage team volunteer shift holds, and use Phil with starter capacity.',
        features: [
          'Live CA AB 488 & IRS Pub 78 good-standing checks',
          'Stage team volunteer shift holds with nonprofits',
          'Phil in Suggest mode with starter monthly capacity',
          '0% platform cut on employee donations & matches',
          'Consolidated 501(c)(3) receipts for participating staff',
        ],
        cta: 'Get started',
        action: 'scroll',
        highlighted: false,
        warmBg: false,
      },
      {
        name: 'Corporate Impact',
        popular: true,
        price: annual ? '$250' : '$300',
        unit: '/mo',
        note: annual
          ? 'Usually best for 50–500 employees · $3,000/yr'
          : 'Usually best for 50–500 employees',
        desc: 'Company-wide employee matching grants, verified volunteer hours, and Phil on iMessage and voice.',
        features: [
          'Everything in Standard, zero per-employee seat fees',
          'Automated 1:1 & custom employee matching rules',
          'Unlimited team volunteer shift holds & verified hours',
          'Approve & Auto modes + custom CSR impact cards',
          'Talk to Phil on iMessage & live voice',
        ],
        cta: 'Start Corporate Impact',
        action: 'scroll',
        highlighted: true,
        warmBg: true,
      },
      {
        name: 'Enterprise',
        popular: false,
        price: '',
        unit: '',
        note: 'Usually best for 500+ employees & global chapters',
        desc: 'Multi-subsidiary budgets, HRIS and payroll sync, and tailored CSR governance.',
        features: [
          'Everything in Corporate Impact',
          'Multi-region & subsidiary matching pools',
          'SSO, HRIS roster sync & payroll giving integration',
          'Tailored ESG, board & impact reporting packets',
          'Direct support & scheduled check-ins',
        ],
        cta: 'Schedule a meeting',
        action: 'schedule',
        highlighted: false,
        warmBg: true,
      },
    ],
    footerNote:
      '100% of every employee gift and corporate match goes to the verified nonprofit (Stripe processing at cost, 0% Mind Light fee). Extra $20, $50, or $100 Phil capacity packs are available anytime.',
  };
}
