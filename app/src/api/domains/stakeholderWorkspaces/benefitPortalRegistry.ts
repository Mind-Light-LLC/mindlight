/**
 * Unified Beneficiary Portal Registry, Deterministic Area/Tax Guideline Engine,
 * and Two-Sided Award Ledger ("who gets the benefit"). Zero `any`, zero em dashes.
 */
import type { DisciplineAuthority } from './disciplineSpecs';

export const RECIPIENT_KINDS = [
  'individual_household',
  'student_scholar',
  'school_institution',
  'community_group',
] as const;
export type RecipientKind = (typeof RECIPIENT_KINDS)[number];

export const RECIPIENT_KIND_LABELS: Readonly<Record<RecipientKind, string>> = {
  individual_household: 'Individual / Household',
  student_scholar: 'Student / Scholar',
  school_institution: 'School / Institution',
  community_group: 'Community Group',
};

export const BENEFIT_CATEGORIES = [
  'scholarship',
  'health',
  'billing',
  'utility',
  'tax',
  'housing',
  'food_pantry',
  'transit',
] as const;
export type BenefitCategory = (typeof BENEFIT_CATEGORIES)[number];

export const BENEFIT_AWARD_STATUSES = [
  'offered',
  'accepted',
  'verified',
  'disbursed',
  'declined',
] as const;
export type BenefitAwardStatus = (typeof BENEFIT_AWARD_STATUSES)[number];

export interface BenefitModuleSpec {
  readonly category: BenefitCategory;
  readonly label: string;
  readonly recipientKinds: readonly RecipientKind[];
  readonly authority: DisciplineAuthority;
  readonly requiredProof: string;
  readonly taxTreatmentNote: string;
  readonly providerMode: 'active' | 'staged_future';
}

export const BENEFIT_MODULE_REGISTRY: Readonly<Record<BenefitCategory, BenefitModuleSpec>> = {
  scholarship: {
    category: 'scholarship',
    label: 'Scholarships & Tuition',
    recipientKinds: ['student_scholar', 'school_institution'],
    authority: 'human_only',
    requiredProof: 'Enrollment letter or student ID',
    taxTreatmentNote: 'IRC Sec. 117: qualified tuition and required fees are generally tax-free.',
    providerMode: 'active',
  },
  health: {
    category: 'health',
    label: 'Health Coverage & Copays',
    recipientKinds: ['individual_household', 'student_scholar'],
    authority: 'approve',
    requiredProof: 'Household size and income attestation',
    taxTreatmentNote: 'Health coverage subsidies and nonprofit medical aid are non-taxable.',
    providerMode: 'active',
  },
  billing: {
    category: 'billing',
    label: 'Medical Billing & 501(r) Relief',
    recipientKinds: ['individual_household', 'student_scholar'],
    authority: 'approve',
    requiredProof: 'Itemized hospital statement and income proof',
    taxTreatmentNote: 'IRS 501(r) hospital charity care write-offs are not taxable income.',
    providerMode: 'active',
  },
  utility: {
    category: 'utility',
    label: 'Utility & Energy Assistance',
    recipientKinds: ['individual_household', 'school_institution', 'community_group'],
    authority: 'approve',
    requiredProof: 'Recent utility bill matching service ZIP',
    taxTreatmentNote: 'LIHEAP and charitable utility credits are excluded from gross income.',
    providerMode: 'active',
  },
  tax: {
    category: 'tax',
    label: 'Tax Credits & VITA Guidance',
    recipientKinds: [
      'individual_household',
      'student_scholar',
      'school_institution',
      'community_group',
    ],
    authority: 'auto',
    requiredProof: 'Filing status and annual household income',
    taxTreatmentNote:
      'General-welfare charitable gifts do not trigger 1099-MISC income for recipients.',
    providerMode: 'active',
  },
  housing: {
    category: 'housing',
    label: 'Housing & Eviction Prevention',
    recipientKinds: ['individual_household', 'student_scholar'],
    authority: 'human_only',
    requiredProof: 'Lease agreement or notice and residency proof',
    taxTreatmentNote: 'Charitable rental and emergency housing grants are non-taxable relief.',
    providerMode: 'staged_future',
  },
  food_pantry: {
    category: 'food_pantry',
    label: 'Food & Pantry Credits',
    recipientKinds: [
      'individual_household',
      'student_scholar',
      'school_institution',
      'community_group',
    ],
    authority: 'auto',
    requiredProof: 'Household dietary profile',
    taxTreatmentNote: 'In-kind food boxes and grocery credits are non-taxable charitable aid.',
    providerMode: 'active',
  },
  transit: {
    category: 'transit',
    label: 'Transit & Mobility Pass',
    recipientKinds: ['individual_household', 'student_scholar'],
    authority: 'approve',
    requiredProof: 'Appointment or school commute schedule',
    taxTreatmentNote: 'Program transit fare credits are non-taxable support.',
    providerMode: 'active',
  },
};

export interface BeneficiaryPortalProfile {
  recipientKind: RecipientKind;
  recipientName: string;
  zipCode: string;
  stateCode: string;
  householdSize: number;
  annualIncomeUsd: number | null;
  filingStatus: 'single' | 'head_of_household' | 'married_joint' | 'institution';
}

export interface AreaBenefitAllotment {
  category: BenefitCategory;
  label: string;
  status: 'provided' | 'eligible' | 'needs_info' | 'not_connected';
  allottedLabel: string;
  basisLabel: string;
  taxTreatmentNote: string;
  authority: DisciplineAuthority;
}

export interface BenefitAwardRecord {
  id: string;
  recipientScopeId: string;
  recipientName: string;
  recipientKind: RecipientKind;
  category: BenefitCategory;
  title: string;
  sponsorName: string;
  amountUsd: number;
  status: BenefitAwardStatus;
  guidelineBasis: string;
  updatedAtIso: string;
}

export interface BeneficiaryPortalState {
  profile: BeneficiaryPortalProfile;
  awards: BenefitAwardRecord[];
}

const FPL_BASE_USD = 15650;
const FPL_PER_PERSON_USD = 5500;
const HIGH_COST_STATES = new Set(['CA', 'NY', 'MA', 'WA', 'NJ', 'CT', 'HI', 'AK']);

export function computeFplPercent(householdSize: number, annualIncomeUsd: number): number {
  const safeSize = Math.max(1, Math.min(12, Math.round(householdSize)));
  const threshold = FPL_BASE_USD + (safeSize - 1) * FPL_PER_PERSON_USD;
  return Math.round((Math.max(0, annualIncomeUsd) / threshold) * 100);
}

export function computeAmiPercent(
  stateCode: string,
  householdSize: number,
  annualIncomeUsd: number,
): number {
  const baseMedian = HIGH_COST_STATES.has(stateCode.trim().toUpperCase()) ? 104000 : 78000;
  const sizeFactor = 0.7 + Math.min(8, Math.max(1, householdSize)) * 0.075;
  return Math.round((Math.max(0, annualIncomeUsd) / (baseMedian * sizeFactor)) * 100);
}

export function computeAreaBenefitAllotments(
  profile: BeneficiaryPortalProfile,
  activeAwards: readonly BenefitAwardRecord[] = [],
): AreaBenefitAllotment[] {
  const hasAreaInputs =
    profile.zipCode.trim().length >= 5 &&
    profile.annualIncomeUsd !== null &&
    Number.isFinite(profile.annualIncomeUsd);
  const fplPct = hasAreaInputs
    ? computeFplPercent(profile.householdSize, profile.annualIncomeUsd ?? 0)
    : null;
  const amiPct = hasAreaInputs
    ? computeAmiPercent(profile.stateCode, profile.householdSize, profile.annualIncomeUsd ?? 0)
    : null;
  const providedByCat = new Map<BenefitCategory, number>();
  for (const a of activeAwards) {
    if (a.status === 'accepted' || a.status === 'verified' || a.status === 'disbursed') {
      providedByCat.set(a.category, (providedByCat.get(a.category) ?? 0) + a.amountUsd);
    }
  }

  const domains: BenefitCategory[] =
    profile.recipientKind === 'student_scholar' || profile.recipientKind === 'school_institution'
      ? ['scholarship', 'health', 'billing', 'utility', 'tax', 'housing']
      : ['health', 'billing', 'utility', 'tax', 'housing'];

  return domains.map((category) => {
    const spec = BENEFIT_MODULE_REGISTRY[category];
    const toAllotment = (
      status: AreaBenefitAllotment['status'],
      allottedLabel: string,
      basisLabel: string,
    ): AreaBenefitAllotment => ({
      category,
      label: spec.label,
      status,
      allottedLabel,
      basisLabel,
      taxTreatmentNote: spec.taxTreatmentNote,
      authority: spec.authority,
    });
    const providedUsd = providedByCat.get(category) ?? 0;
    if (providedUsd > 0) {
      const basis =
        fplPct !== null
          ? `${fplPct}% FPL, ZIP ${profile.zipCode}`
          : `ZIP ${profile.zipCode || 'Pending'}`;
      return toAllotment('provided', `$${providedUsd.toLocaleString()} active`, basis);
    }
    if (spec.providerMode === 'staged_future' && amiPct !== null && amiPct > 80) {
      return toAllotment(
        'not_connected',
        'Available when offered',
        `${amiPct}% AMI exceeds 80% HUD tier in ${profile.stateCode || 'area'}`,
      );
    }
    if (!hasAreaInputs || fplPct === null || amiPct === null) {
      return toAllotment(
        'needs_info',
        'Enter ZIP and income',
        'Needed to compute local FPL/AMI and tax-guideline allotment',
      );
    }
    if (category === 'scholarship') {
      const tier =
        profile.recipientKind === 'school_institution' ? 'School grant pool' : 'Scholar tier';
      return toAllotment(
        'eligible',
        fplPct <= 250 ? 'Up to $2,500/term' : 'Merit & org awards',
        `${fplPct}% FPL, ${tier}`,
      );
    }
    if (category === 'health') {
      const cap =
        fplPct <= 138
          ? 'Medicaid / $0 copay'
          : fplPct <= 250
            ? 'ACA CSR + $350 copay'
            : 'Nonprofit clinic aid';
      return toAllotment('eligible', cap, `${fplPct}% FPL in ${profile.stateCode}`);
    }
    if (category === 'billing') {
      const cap =
        fplPct <= 200
          ? '100% 501(r) charity care'
          : fplPct <= 400
            ? 'Sliding-scale bill relief'
            : 'Case review';
      return toAllotment('eligible', cap, `${fplPct}% FPL hospital 501(r) guideline`);
    }
    if (category === 'utility') {
      const cap =
        amiPct <= 60
          ? 'Up to $650/yr LIHEAP'
          : fplPct <= 200
            ? 'Up to $320/yr discount'
            : 'Program referral';
      return toAllotment('eligible', cap, `${amiPct}% AMI, ZIP ${profile.zipCode}`);
    }
    if (category === 'tax') {
      const cap = fplPct <= 250 ? 'EITC + VITA free prep' : 'Charitable gift exclusion';
      return toAllotment(
        'eligible',
        cap,
        `${profile.filingStatus.replace(/_/g, ' ')}, ${fplPct}% FPL`,
      );
    }
    const housingCap =
      amiPct <= 50
        ? 'Up to $1,800 rental aid'
        : amiPct <= 80
          ? 'Eviction clinic + deposit'
          : 'Available when offered';
    return toAllotment(
      amiPct <= 80 ? 'eligible' : 'not_connected',
      housingCap,
      `${amiPct}% HUD AMI in ${profile.stateCode}`,
    );
  });
}

const PORTAL_STORAGE_PREFIX = 'ml_beneficiary_portal_v1:';

export function defaultPortalState(scopeId: string, isPreview: boolean): BeneficiaryPortalState {
  if (!isPreview) {
    return {
      profile: {
        recipientKind: 'individual_household',
        recipientName: '',
        zipCode: '',
        stateCode: 'CA',
        householdSize: 1,
        annualIncomeUsd: null,
        filingStatus: 'single',
      },
      awards: [],
    };
  }
  return {
    profile: {
      recipientKind: 'student_scholar',
      recipientName: 'Maya Lin Household',
      zipCode: '94612',
      stateCode: 'CA',
      householdSize: 3,
      annualIncomeUsd: 38500,
      filingStatus: 'head_of_household',
    },
    awards: [
      {
        id: 'awd-scholar-1',
        recipientScopeId: scopeId,
        recipientName: 'Maya Lin (Scholar)',
        recipientKind: 'student_scholar',
        category: 'scholarship',
        title: 'East Bay STEM & Community Scholarship',
        sponsorName: 'Mind Light Test Nonprofit',
        amountUsd: 1500,
        status: 'offered',
        guidelineBasis: 'IRC Sec. 117 tax-free tuition award',
        updatedAtIso: '2026-12-07T00:00:00.000Z',
      },
      {
        id: 'awd-util-1',
        recipientScopeId: scopeId,
        recipientName: 'Maya Lin Household',
        recipientKind: 'individual_household',
        category: 'utility',
        title: 'Winter PG&E Utility Credit',
        sponsorName: 'Mind Light Test Nonprofit',
        amountUsd: 320,
        status: 'accepted',
        guidelineBasis: '42% AMI, CA CARE/LIHEAP tier',
        updatedAtIso: '2026-12-06T00:00:00.000Z',
      },
      {
        id: 'awd-school-1',
        recipientScopeId: 'school-oakland-elem',
        recipientName: 'Franklin Elementary Reading Lab',
        recipientKind: 'school_institution',
        category: 'scholarship',
        title: 'Classroom Library & Chromebook Allotment',
        sponsorName: 'Mind Light Test Nonprofit',
        amountUsd: 4200,
        status: 'verified',
        guidelineBasis: 'Title I school grant allotment',
        updatedAtIso: '2026-12-05T00:00:00.000Z',
      },
    ],
  };
}

export function loadBeneficiaryPortalState(
  scopeId: string,
  isPreview: boolean,
): BeneficiaryPortalState {
  if (typeof window === 'undefined') return defaultPortalState(scopeId, isPreview);
  try {
    const raw = window.localStorage.getItem(`${PORTAL_STORAGE_PREFIX}${scopeId}`);
    if (!raw) return defaultPortalState(scopeId, isPreview);
    return JSON.parse(raw) as BeneficiaryPortalState;
  } catch {
    return defaultPortalState(scopeId, isPreview);
  }
}

export function saveBeneficiaryPortalState(scopeId: string, state: BeneficiaryPortalState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PORTAL_STORAGE_PREFIX}${scopeId}`, JSON.stringify(state));
  } catch {
    /* ignore storage errors */
  }
}
