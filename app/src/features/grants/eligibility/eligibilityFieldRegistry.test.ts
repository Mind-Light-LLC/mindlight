import { describe, it, expect } from 'vitest';
import {
  ELIGIBILITY_FIELD_REGISTRY,
  matchRegistryEntry,
  ORG_FIELD_LABELS,
  type OrgProfileSnapshot,
} from './eligibilityFieldRegistry';

/**
 * The field registry is pure and code-only. Each entry's matcher must hit its
 * intended labels and miss others, and each predicate must return a definite
 * pass/fail only when the org data clearly answers, else the honest
 * needs_review (including null fields and the fallback profile).
 */

function profile(overrides: Partial<OrgProfileSnapshot> = {}): OrgProfileSnapshot {
  return {
    irsSubsection: null,
    irsClassification: null,
    country: 'US',
    registeredJurisdictions: [],
    annualRevenue: null,
    foundedYear: null,
    requestedAmount: null,
    ...overrides,
  };
}

describe('matchRegistryEntry', () => {
  it('matches the tax-exempt entry on 501(c)(3) phrasings', () => {
    expect(matchRegistryEntry('501(c)(3) status required')?.id).toBe('tax_exempt_501c3');
    expect(matchRegistryEntry('Applicant must be TAX-EXEMPT')?.id).toBe('tax_exempt_501c3');
  });

  it('matches the geography entry on jurisdiction phrasings', () => {
    expect(matchRegistryEntry('Must operate in California')?.id).toBe('service_geography');
    expect(matchRegistryEntry('Service area limited to the region')?.id).toBe('service_geography');
  });

  it('matches the org-age entry on operating-history phrasings', () => {
    expect(matchRegistryEntry('Minimum three years of operation')?.id).toBe('organization_age');
  });

  it('matches the operating-budget entry on budget phrasings', () => {
    expect(matchRegistryEntry('Annual operating budget under $2M')?.id).toBe('operating_budget');
  });

  it('matches the requested-amount entry on award-cap phrasings', () => {
    expect(matchRegistryEntry('Maximum award of $50,000')?.id).toBe('requested_amount_vs_cap');
  });

  it('returns null when nothing matches', () => {
    expect(matchRegistryEntry('Provide a signed board resolution')).toBeNull();
  });
});

describe('tax-exempt predicate', () => {
  const entry = ELIGIBILITY_FIELD_REGISTRY.find((e) => e.id === 'tax_exempt_501c3');

  it('passes for a 501c3 subsection', () => {
    const v = entry?.evaluate(profile({ irsSubsection: '501c3' }));
    expect(v?.status).toBe('pass');
  });

  it('fails for a non-501c3 subsection', () => {
    const v = entry?.evaluate(profile({ irsSubsection: '501c6' }));
    expect(v?.status).toBe('fail');
  });

  it('needs_review when the subsection is null (fallback profile)', () => {
    const v = entry?.evaluate(profile());
    expect(v?.status).toBe('needs_review');
  });
});

describe('threshold-bearing predicates stay needs_review (no free-text parse)', () => {
  it('org age needs_review even when a founded year is present', () => {
    const entry = ELIGIBILITY_FIELD_REGISTRY.find((e) => e.id === 'organization_age');
    expect(entry?.evaluate(profile({ foundedYear: 2018 }))?.status).toBe('needs_review');
    expect(entry?.evaluate(profile())?.status).toBe('needs_review');
  });

  it('operating budget needs_review even when revenue is present', () => {
    const entry = ELIGIBILITY_FIELD_REGISTRY.find((e) => e.id === 'operating_budget');
    expect(entry?.evaluate(profile({ annualRevenue: 750000 }))?.status).toBe('needs_review');
  });

  it('geography needs_review even when jurisdictions are present', () => {
    const entry = ELIGIBILITY_FIELD_REGISTRY.find((e) => e.id === 'service_geography');
    expect(entry?.evaluate(profile({ registeredJurisdictions: ['US-CA'] }))?.status).toBe(
      'needs_review',
    );
  });

  it('requested amount needs_review even when an amount is present', () => {
    const entry = ELIGIBILITY_FIELD_REGISTRY.find((e) => e.id === 'requested_amount_vs_cap');
    expect(entry?.evaluate(profile({ requestedAmount: 40000 }))?.status).toBe('needs_review');
  });
});

describe('registry shape', () => {
  it('every entry has a stable id, field refs, and a missing-data question', () => {
    for (const entry of ELIGIBILITY_FIELD_REGISTRY) {
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.fieldRefs.length).toBeGreaterThan(0);
      expect(entry.missingDataQuestion.length).toBeGreaterThan(0);
      for (const ref of entry.fieldRefs) {
        expect(ORG_FIELD_LABELS[ref]).toBeTruthy();
      }
    }
  });
});
