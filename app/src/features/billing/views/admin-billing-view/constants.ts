import { Zap, Star, Rocket, Building2 } from 'lucide-react';

// Mirrors the live catalog (FALLBACK_TIERS in @hooks/useStripePricing):
// Standard free / Plus $50 / Pro $250 / Enterprise custom. Ids must stay
// 'plus' | 'pro' so handlePlanSelect maps directly to checkout plan tiers.
// Pro Max stopped being sold on 2026-10-05.
export const PLANS = [
  {
    id: 'free',
    name: 'Standard',
    price: '$0',
    period: '/forever',
    color: '#22C55E',
    icon: Star,
    rank: 0,
    features: [
      'Unlimited team members (no per-seat fees)',
      'Default workspace widgets and Phil in Suggest mode',
      'Starter monthly organization Phil usage capacity',
      'Grant Management (Writing, Scheduling, Data Aggregation)',
      'Donor Management',
      'Up to 3 Programs & 3 Campaigns',
      'AI Grant Writer',
    ],
  },
  {
    id: 'plus',
    name: 'Mind Light Plus',
    price: '$50',
    period: '/month',
    color: '#D4AF37',
    popular: true,
    icon: Zap,
    rank: 1,
    features: [
      'Everything in Standard, with unlimited team members',
      'Standard monthly organization Phil usage capacity (+ $20/$50/$100 top-up packs)',
      'Approve mode + build up to 5 custom widgets & install shared widgets',
      'Talk to Phil by voice',
      'Finances, Donors and Programs, each opening on your role',
      'Giving Map campaigns, grant tracking and financial tools',
    ],
  },
  {
    id: 'pro',
    name: 'Mind Light Pro',
    price: '$250',
    period: '/month',
    color: '#1F2937',
    icon: Rocket,
    rank: 2,
    features: [
      'Everything in Plus, with unlimited team members',
      'Expanded monthly organization Phil usage capacity (+ $20/$50/$100 top-up packs)',
      'Auto mode + unlimited custom widgets & kits',
      'Talk to Phil by voice',
      '990 prep, audit packets, and full grant reports',
      'Donor intelligence',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Reach out for pricing',
    period: '',
    color: '#111827',
    icon: Building2,
    rank: 3,
    features: [
      'Everything in Pro',
      'Custom organization usage capacity and multi-chapter permissions',
      'Dedicated onboarding and data migration',
      'Custom governance, audit and reporting workflows',
      'Direct priority support and scheduled check-ins',
    ],
  },
];
