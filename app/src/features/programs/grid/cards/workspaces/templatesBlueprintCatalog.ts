/**
 * Curated blueprint catalog for the Interactive Program Blueprint Configurator
 * (`templates` card popup). Pure definitions for Youth Arts, Food Pantry, Case
 * Management, Housing Support, and Community Clinic.
 */

export interface BlueprintOption {
  id: string;
  label: string;
  catalogTemplateId: string;
  defaultName: string;
  category: string;
  frequency: string;
  summary: string;
  kpis: ReadonlyArray<{ metric: string; target: string }>;
  milestones: readonly string[];
}

export const BLUEPRINT_CADENCES = ['Weekly', 'Daily', 'Monthly', 'Year-Round'] as const;

export const BLUEPRINT_OPTIONS: readonly BlueprintOption[] = [
  {
    id: 'youth-arts',
    label: 'Youth Arts',
    catalogTemplateId: 'community-arts',
    defaultName: 'Youth Arts Studio',
    category: 'arts',
    frequency: 'Weekly',
    summary:
      'After-school studio cohorts with teaching artist shifts, supply tracking, and showcases.',
    kpis: [
      { metric: 'Youth artists enrolled per term', target: '90' },
      { metric: 'Completed portfolio pieces', target: '60' },
      { metric: 'Weekly studio attendance rate (%)', target: '85' },
    ],
    milestones: [
      'Guardian consent & intake',
      'Cohort placement',
      'Mid-term critique',
      'Community showcase',
    ],
  },
  {
    id: 'food-pantry',
    label: 'Food Pantry',
    catalogTemplateId: 'food-pantry',
    defaultName: 'Community Food Pantry',
    category: 'food',
    frequency: 'Weekly',
    summary:
      'Weekly grocery distribution with household intake, cold-storage counts, and shift coverage.',
    kpis: [
      { metric: 'Households served per week', target: '150' },
      { metric: 'Pounds of food distributed', target: '4000' },
      { metric: 'Repeat household retention (%)', target: '80' },
    ],
    milestones: [
      'Household intake check-in',
      'Dietary & size tagging',
      'Distribution pickup',
      '30-day follow-up',
    ],
  },
  {
    id: 'case-management',
    label: 'Case Management',
    catalogTemplateId: 'resettlement',
    defaultName: 'Stabilization Case Management',
    category: 'community',
    frequency: 'Year-Round',
    summary:
      'One-on-one barrier removal with intake assessments, referrals, and 90-day stability reviews.',
    kpis: [
      { metric: 'Active caseload households', target: '75' },
      { metric: 'Warm referrals completed', target: '120' },
      { metric: '90-day stability milestones met', target: '60' },
    ],
    milestones: [
      'Triage & safety intake',
      'Service plan signed',
      'Benefits & partner referral',
      '90-day stability review',
    ],
  },
  {
    id: 'housing-support',
    label: 'Housing Support',
    catalogTemplateId: 'emergency-shelter',
    defaultName: 'Housing Navigation & Support',
    category: 'housing',
    frequency: 'Daily',
    summary:
      'Shelter-to-housing navigation with bed/voucher tracking, landlord outreach, and move-in support.',
    kpis: [
      { metric: 'Households navigated per month', target: '65' },
      { metric: 'Permanent housing placements', target: '25' },
      { metric: '6-month housing retention (%)', target: '88' },
    ],
    milestones: [
      'Coordinated entry intake',
      'Document readiness',
      'Housing voucher match',
      'Lease & move-in check',
    ],
  },
  {
    id: 'community-clinic',
    label: 'Community Clinic',
    catalogTemplateId: 'mobile-health',
    defaultName: 'Community Wellness Clinic',
    category: 'health',
    frequency: 'Weekly',
    summary:
      'Preventive care clinics with site schedules, supply inventory, and specialist referral follow-up.',
    kpis: [
      { metric: 'Patient visits per month', target: '180' },
      { metric: 'Preventive screenings completed', target: '140' },
      { metric: 'Specialist referrals closed', target: '60' },
    ],
    milestones: [
      'Patient triage & vitals',
      'Clinician visit',
      'Care plan & supplies',
      '14-day referral follow-up',
    ],
  },
];
