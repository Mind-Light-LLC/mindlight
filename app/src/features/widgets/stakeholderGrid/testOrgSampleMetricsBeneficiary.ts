/**
 * Citation-grounded sample card projections for all 5 Beneficiary (Household) workspace tabs
 * (`My Benefits`, `Food & Pantry`, `Family Services`, `Appointments`, `Documents`)
 * on the Mind Light Test Nonprofit (`D-2026-10-06a`).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { buildSampleMetric } from './testOrgSampleMetricsGovernance';

export const BENEFICIARY_SAMPLE_METRICS: Readonly<Record<string, StakeholderCardResolvedData>> = {
  'track-assistance-claim': buildSampleMetric({
    headlineValue: 'Approved',
    headlineUnit: '$185 utility',
    subline: 'Winter utility credit approved Dec 4 reusing verified residency doc on file',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Winter Utility Relief', current: 185, max: 185, formatted: '$185 approved' },
      ],
    },
    citationToken: 'household_claim:util-4812',
    tableName: 'beneficiary_pass_allowances',
    fields: [
      { label: 'Privacy boundary', value: 'Household-private RLS (zero donor/funder access)' },
    ],
  }),
  'ben-allowed-merchants': buildSampleMetric({
    headlineValue: '3 MCCs',
    headlineUnit: 'active now',
    subline: 'Approved for Grocery Markets, BART/AC Transit, and PG&E/EBMUD Utilities',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'donut',
      ariaLabel: 'Pass allowance by category',
      slices: [
        { label: 'Grocery', value: 160, displayValue: '$160' },
        { label: 'Transit', value: 50, displayValue: '$50' },
        { label: 'Utility', value: 35, displayValue: '$35' },
      ],
    },
    citationToken: 'ben_mcc_rules:pass-4812',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Blocked categories', value: 'Cash, alcohol, gambling blocked at rail' }],
  }),
  'ben-zero-pii-shield': buildSampleMetric({
    headlineValue: 'Zero-PII',
    headlineUnit: 'attested',
    subline: 'Zero SSN, home street address, or case notes stored on your Mind Light Pass',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Household Privacy Shield', current: 4, max: 4, formatted: '4/4 guards active' },
      ],
    },
    citationToken: 'ben_privacy_proof:4812',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Funder/donor visibility', value: '0% (strictly blocked by RLS)' }],
  }),
  'pantry-slot-reservation': buildSampleMetric({
    headlineValue: 'Thu 4:30 PM',
    headlineUnit: 'Express Bay B',
    subline: 'Fresh produce + halal protein preference saved; QR ready in Apple Wallet',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Weekly Express Slot', current: 1, max: 1, formatted: 'Thu 4:30-5:00 PM' }],
    },
    citationToken: 'pantry_slot:hh-4812-thu',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Paper intake required', value: 'None (Express QR pass active)' }],
  }),
  'ben-dietary-preferences': buildSampleMetric({
    headlineValue: 'Saved',
    headlineUnit: '4 household',
    subline: 'Halal protein, peanut-free snacks, fresh greens, and size-4 diapers pre-packed',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Custom Box Profile', current: 4, max: 4, formatted: '4 preferences active' },
      ],
    },
    citationToken: 'ben_dietary:hh-4812',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Update anytime', value: 'Edit here or text Phil before Wednesday' }],
  }),
  'ben-express-qr-pickup': buildSampleMetric({
    headlineValue: 'Bay B QR',
    headlineUnit: '4 sec scan',
    subline: 'Dignified walk-up pickup: scan Apple Wallet pass with zero public sign-in sheet',
    provenanceBadge: 'Workspace record',
    chart: { kind: 'sparkline', ariaLabel: 'Recent weekly pickups', points: [1, 2, 3, 4] },
    citationToken: 'ben_qr_bay:pass-4812',
    tableName: 'wallet_pass_devices',
    fields: [{ label: 'Pickup address', value: 'Oakland Community Hub, Express Bay B' }],
  }),
  'ben-nutrition-credits': buildSampleMetric({
    headlineValue: '$45.00',
    headlineUnit: 'Market Match',
    subline: 'Supplemental California Market Match produce credit active through Dec 31',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Produce Match Balance', current: 45, max: 60, formatted: '$45 of $60 left' },
      ],
    },
    citationToken: 'ben_produce_match:dec26',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Accepted at', value: 'Grand Lake & Fruitvale Farmers Markets' }],
  }),
  'family-program-enrollment': buildSampleMetric({
    headlineValue: '2 enrolled',
    headlineUnit: 'Tue / Thu',
    subline: 'After-School Reading Lab (Grade 3) & Family Financial Wellness Workshop',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'bars',
      ariaLabel: 'Monthly sessions attended',
      groups: [
        { label: 'Sep', primary: 6, secondary: 6 },
        { label: 'Oct', primary: 8, secondary: 8 },
        { label: 'Nov', primary: 8, secondary: 8 },
      ],
    },
    citationToken: 'program_enroll:hh-4812-reading',
    tableName: 'program_enrollments',
    fields: [{ label: 'Text reminders', value: 'iMessage reminders active (24h prior)' }],
  }),
  'ben-youth-reading-progress': buildSampleMetric({
    headlineValue: '22 sessions',
    headlineUnit: 'Level M -> O',
    subline: '14 books completed this fall; Winter Book Fair $30 voucher unlocked',
    provenanceBadge: 'Workspace record',
    chart: { kind: 'sparkline', ariaLabel: 'Books completed', points: [3, 7, 11, 14] },
    citationToken: 'ben_reading_milestones:hh-4812',
    tableName: 'program_enrollments',
    fields: [{ label: 'Mentor note', value: 'Fluency & comprehension up 2 grade bands' }],
  }),
  'ben-workshop-calendar': buildSampleMetric({
    headlineValue: 'Sat Dec 14',
    headlineUnit: 'Childcare ON',
    subline: 'Winter Tenant Rights & Utility Savings Clinic (10:30 AM, free hot lunch + childcare)',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Family RSVP (2 seats)', current: 2, max: 2, formatted: 'Confirmed' }],
    },
    citationToken: 'ben_workshop:dec14',
    tableName: 'program_enrollments',
    fields: [{ label: 'Childcare reserved', value: 'Yes (ages 4-10 playroom)' }],
  }),
  'caseworker-appointments': buildSampleMetric({
    headlineValue: 'Dec 11',
    headlineUnit: '2:00 PM PT',
    subline: 'Confidential 20-minute check-in with Coordinator Maya Lin (Room 3 / Phone)',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [{ label: 'Coordinator Check-In', current: 1, max: 1, formatted: 'Confirmed Dec 11' }],
    },
    citationToken: 'case_appt:hh-4812-dec11',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Reschedule option', value: '1-tap via card or text Phil anytime' }],
  }),
  'ben-imessage-reschedule': buildSampleMetric({
    headlineValue: '4 langs',
    headlineUnit: '1-text swap',
    subline: 'English, Spanish, Cantonese, and Arabic support; text "move Thursday" anytime',
    provenanceBadge: 'Workspace record',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Language & SMS Support', current: 1, max: 1, formatted: 'Active on iPhone' },
      ],
    },
    citationToken: 'ben_lang_prefs:hh-4812',
    tableName: 'wallet_pass_devices',
    fields: [{ label: 'Confidentiality', value: 'No health/clinical PHI over SMS' }],
  }),
  'ben-transit-voucher-ride': buildSampleMetric({
    headlineValue: '$12.00',
    headlineUnit: 'Clipper / BART',
    subline: 'Round-trip transit fare loaded on Mind Light Pass for Dec 11 check-in day',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Check-In Transit Credit', current: 12, max: 12, formatted: '$12.00 active' },
      ],
    },
    citationToken: 'ben_transit_ride:dec11',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'MCC guardrail', value: 'MCC 4111 Commuter Transit approved' }],
  }),
  'household-document-vault': buildSampleMetric({
    headlineValue: '3 files',
    headlineUnit: 'AES-256 RLS',
    subline: 'Residency verification, utility approval letter, and transit pass eligibility',
    provenanceBadge: 'Verified ledger',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Encrypted Household Vault', current: 3, max: 3, formatted: 'Private to you' },
      ],
    },
    citationToken: 'hh_vault:4812-encrypted',
    tableName: 'wallet_pass_devices',
    fields: [{ label: 'External sharing', value: 'Blocked unless explicitly shared by you' }],
  }),
  'ben-reusable-eligibility-proof': buildSampleMetric({
    headlineValue: 'Verified',
    headlineUnit: 'valid 12 mo',
    subline: 'Alameda residency & household size verified once; re-used across 3 programs',
    provenanceBadge: 'Coordinator signed',
    chart: {
      kind: 'allocation',
      items: [
        { label: 'Verify-Once Passport', current: 3, max: 3, formatted: '3 programs linked' },
      ],
    },
    citationToken: 'ben_verify_once:hh-4812',
    tableName: 'beneficiary_pass_allowances',
    fields: [{ label: 'Forms skipped', value: '3 duplicate intake packets avoided' }],
  }),
  'ben-sharing-consent-log': buildSampleMetric({
    headlineValue: '1 share',
    headlineUnit: 'you approved',
    subline: 'Dec 4 utility verification shared ONLY with Mind Light coordinator Maya Lin',
    provenanceBadge: 'Verified ledger',
    chart: { kind: 'sparkline', ariaLabel: 'Authorized vault shares', points: [0, 0, 1, 1] },
    citationToken: 'ben_consent_log:hh-4812',
    tableName: 'phil_governance_events',
    fields: [{ label: 'Revoke access', value: '1-tap revoke available anytime' }],
  }),
};
