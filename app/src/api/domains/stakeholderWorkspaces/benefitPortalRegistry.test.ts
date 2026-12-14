import { describe, expect, it } from 'vitest';
import {
  BENEFIT_MODULE_REGISTRY,
  RECIPIENT_KINDS,
  computeAmiPercent,
  computeAreaBenefitAllotments,
  computeFplPercent,
  defaultPortalState,
  type BeneficiaryPortalProfile,
} from './benefitPortalRegistry';

describe('benefitPortalRegistry', () => {
  it('computes FPL and AMI percentages deterministically', () => {
    // 3-person household: 15650 + 2 * 5500 = 26650 -> 26650 = 100% FPL
    expect(computeFplPercent(3, 26650)).toBe(100);
    expect(computeAmiPercent('CA', 3, 38500)).toBeLessThan(60);
  });

  it('returns Health, Billing, Utility, Tax, Housing, and Scholarship allotments for students and schools', () => {
    const profile: BeneficiaryPortalProfile = {
      recipientKind: 'student_scholar',
      recipientName: 'Maya Lin',
      zipCode: '94612',
      stateCode: 'CA',
      householdSize: 3,
      annualIncomeUsd: 35000,
      filingStatus: 'head_of_household',
    };
    const allotments = computeAreaBenefitAllotments(profile);
    expect(allotments.map((a) => a.category)).toEqual([
      'scholarship',
      'health',
      'billing',
      'utility',
      'tax',
      'housing',
    ]);
    expect(allotments.every((a) => a.status === 'eligible')).toBe(true);
    expect(allotments.find((a) => a.category === 'tax')?.taxTreatmentNote).toContain('1099-MISC');
  });

  it('marks allotments as needs_info when ZIP or income is missing, and marks housing not_connected above 80% AMI', () => {
    const missing = computeAreaBenefitAllotments({
      recipientKind: 'individual_household',
      recipientName: '',
      zipCode: '',
      stateCode: 'CA',
      householdSize: 1,
      annualIncomeUsd: null,
      filingStatus: 'single',
    });
    expect(missing.every((a) => a.status === 'needs_info')).toBe(true);

    const highIncome = computeAreaBenefitAllotments({
      recipientKind: 'individual_household',
      recipientName: 'High Earner',
      zipCode: '94612',
      stateCode: 'CA',
      householdSize: 1,
      annualIncomeUsd: 150000,
      filingStatus: 'single',
    });
    expect(highIncome.find((a) => a.category === 'housing')?.status).toBe('not_connected');
  });

  it('marks domains with accepted/verified/disbursed awards as provided', () => {
    const preview = defaultPortalState('ben-1', true);
    const allotments = computeAreaBenefitAllotments(preview.profile, preview.awards);
    expect(allotments.find((a) => a.category === 'utility')?.status).toBe('provided');
    expect(allotments.find((a) => a.category === 'utility')?.allottedLabel).toContain('$320');
  });

  it('covers all recipient kinds across the benefit module registry', () => {
    expect(RECIPIENT_KINDS).toEqual([
      'individual_household',
      'student_scholar',
      'school_institution',
      'community_group',
    ]);
    expect(BENEFIT_MODULE_REGISTRY.scholarship.authority).toBe('human_only');
    expect(BENEFIT_MODULE_REGISTRY.tax.authority).toBe('auto');
  });
});
