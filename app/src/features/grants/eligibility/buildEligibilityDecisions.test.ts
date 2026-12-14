import { describe, it, expect } from 'vitest';
import {
  buildEligibilityDecisions,
  deriveMissingDataFromDecisions,
} from './buildEligibilityDecisions';
import type { OrgProfileSnapshot } from './eligibilityFieldRegistry';
import type { EligibilityCriterion } from '../types/eligibilityTrail';
import type { EligibilityDecision } from '@api';

/**
 * The decision engine is pure and IO-free. It upgrades an unknown trail criterion
 * to a deterministic pass/fail when the registry resolves it, carries the model's
 * status when no rule matches, marks leftover unknown as needs_review, keeps
 * order_index stable, and never fabricates a citation.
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

function criterion(overrides: Partial<EligibilityCriterion> = {}): EligibilityCriterion {
  return {
    label: 'A criterion',
    status: 'unknown',
    reason: '',
    citation: null,
    ...overrides,
  };
}

const BASE = { applicationId: 'app1', nonprofitId: 'org1' };

describe('buildEligibilityDecisions', () => {
  it('upgrades an unknown 501c3 criterion to a deterministic pass', () => {
    const { inserts, missingData } = buildEligibilityDecisions({
      ...BASE,
      profile: profile({ irsSubsection: '501c3' }),
      trailCriteria: [criterion({ label: '501(c)(3) status required', status: 'unknown' })],
    });
    expect(inserts).toHaveLength(1);
    expect(inserts[0].status).toBe('pass');
    expect(inserts[0].method).toBe('deterministic');
    expect(inserts[0].field_refs).toEqual(['irs_subsection']);
    expect(missingData).toHaveLength(0);
  });

  it('upgrades an unknown 501c3 criterion to a deterministic fail', () => {
    const { inserts } = buildEligibilityDecisions({
      ...BASE,
      profile: profile({ irsSubsection: '501c6' }),
      trailCriteria: [criterion({ label: '501(c)(3) status required' })],
    });
    expect(inserts[0].status).toBe('fail');
    expect(inserts[0].method).toBe('deterministic');
  });

  it('emits deterministic needs_review with a missing-data entry when the field is null', () => {
    const { inserts, missingData } = buildEligibilityDecisions({
      ...BASE,
      profile: profile(),
      trailCriteria: [criterion({ label: '501(c)(3) status required' })],
    });
    expect(inserts[0].status).toBe('needs_review');
    expect(inserts[0].method).toBe('deterministic');
    expect(missingData).toHaveLength(1);
    expect(missingData[0].fieldRefs).toEqual(['irs_subsection']);
  });

  it('carries the model status when no rule matches', () => {
    const { inserts, missingData } = buildEligibilityDecisions({
      ...BASE,
      profile: profile(),
      trailCriteria: [
        criterion({ label: 'Signed board resolution', status: 'pass' }),
        criterion({ label: 'Environmental review letter', status: 'blocker' }),
        criterion({ label: 'Community references', status: 'unknown' }),
      ],
    });
    expect(inserts.map((i) => i.status)).toEqual(['pass', 'fail', 'needs_review']);
    expect(inserts.every((i) => i.method === 'model')).toBe(true);
    // Only the unknown one adds a missing-data entry.
    expect(missingData).toHaveLength(1);
    expect(missingData[0].criterionLabel).toBe('Community references');
  });

  it('carries a real citation forward but never fabricates one', () => {
    const { inserts } = buildEligibilityDecisions({
      ...BASE,
      profile: profile({ irsSubsection: '501c3' }),
      trailCriteria: [
        criterion({
          label: '501(c)(3) status required',
          citation: { kind: 'nofo', refId: 'p3', snippet: 'Eligible applicants are 501(c)(3).' },
        }),
        criterion({ label: 'Signed board resolution', status: 'pass', citation: null }),
      ],
    });
    expect(inserts[0].citation).toEqual({
      kind: 'nofo',
      ref_id: 'p3',
      snippet: 'Eligible applicants are 501(c)(3).',
    });
    expect(inserts[1].citation).toBeNull();
  });

  it('keeps order_index stable across duplicate labels', () => {
    const { inserts } = buildEligibilityDecisions({
      ...BASE,
      profile: profile(),
      trailCriteria: [criterion({ label: 'Same label' }), criterion({ label: 'Same label' })],
    });
    expect(inserts.map((i) => i.order_index)).toEqual([0, 1]);
  });

  it('yields no inserts and no missing-data for an empty trail', () => {
    const { inserts, missingData } = buildEligibilityDecisions({
      ...BASE,
      profile: profile(),
      trailCriteria: [],
    });
    expect(inserts).toEqual([]);
    expect(missingData).toEqual([]);
  });
});

describe('deriveMissingDataFromDecisions', () => {
  function decision(overrides: Partial<EligibilityDecision> = {}): EligibilityDecision {
    return {
      id: 'd1',
      applicationId: 'app1',
      criterionLabel: '501(c)(3) status required',
      status: 'needs_review',
      method: 'deterministic',
      reason: 'IRS subsection is not on file.',
      citation: null,
      fieldRefs: ['irs_subsection'],
      orderIndex: 0,
      ...overrides,
    };
  }

  it('surfaces only needs_review decisions with resolved field labels', () => {
    const items = deriveMissingDataFromDecisions([decision(), decision({ status: 'pass' })]);
    expect(items).toHaveLength(1);
    expect(items[0].fieldLabels).toEqual(['IRS tax-exempt subsection']);
    expect(items[0].question.length).toBeGreaterThan(0);
  });

  it('drops drifted field ids and falls back to the human-review question', () => {
    const items = deriveMissingDataFromDecisions([
      decision({ criterionLabel: 'Unmatched criterion', fieldRefs: ['bogus'] as never }),
    ]);
    expect(items[0].fieldLabels).toEqual([]);
    expect(items[0].question).toMatch(/human review/i);
  });
});
