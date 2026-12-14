import { describe, expect, it } from 'vitest';

import {
  fetchPhilStructuredGrounding,
  withStructuredGroundingSourceContext,
  PHIL_STRUCTURED_GROUNDING_SOURCE_KEY,
  PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT,
  type StructuredGroundingReader,
} from './structuredRecordRetrieval';
import type {
  StructuredQueryResult,
  StructuredProgram,
  StructuredGrant,
  DonationsSummary,
  StructuredProgramRollup,
  StructuredOrgRollup,
} from '@api';

// ── Fixtures (no donor identity fields anywhere) ────────────────────────────

const ok = <T>(data: T): StructuredQueryResult<T> => ({ data, error: null });
const fail = <T>(message: string): StructuredQueryResult<T> => ({
  data: null,
  error: new Error(message),
});

const program = (id: string): StructuredProgram => ({
  id,
  nonprofitId: 'np-1',
  name: `Program ${id}`,
  status: 'active',
  budget: 1000,
  focusArea: 'education',
  startDate: '2026-01-01',
  beneficiariesServed: 50,
});

const grant = (id: string): StructuredGrant => ({
  id,
  nonprofitId: 'np-1',
  title: `Grant ${id}`,
  grantName: `Grant ${id}`,
  funderName: 'Some Foundation',
  status: 'open',
  amountRequested: 25000,
  deadline: '2026-06-01',
  focusArea: 'education',
});

const donationsSummary: DonationsSummary = {
  totalCount: 10,
  completedCount: 8,
  completedSum: 4200,
  last90dCount: 3,
  last90dSum: 900,
  mixedCurrency: false,
  currencies: ['USD'],
  byProgram: [{ programId: 'p1', completedCount: 4, completedSum: 2000 }],
};

const programRollup = (programId: string): StructuredProgramRollup => ({
  programId,
  grantApplicationsOpen: 0,
  grantApplicationsAwarded: 0,
  amountRequestedOpenSum: 0,
  amountAwardedSum: 0,
  linkedCampaigns: 0,
  donationsCompletedCount: 4,
  donationsCompletedSum: 2000,
  upcomingEvents60d: 0,
  teamAssignmentsActive: 0,
});

const orgRollup: StructuredOrgRollup = {
  activePrograms: 2,
  openGrantApplications: 1,
  awardedGrantApplications: 0,
  donations90dCount: 3,
  donations90dSum: 900,
  upcomingEvents30d: 0,
  mixedCurrency: false,
};

const makeReader = (
  overrides: Partial<StructuredGroundingReader> = {},
): StructuredGroundingReader => ({
  queryPrograms: async () => ok([program('p1'), program('p2')]),
  queryWorkspaceGrants: async () => ok([grant('g1')]),
  queryDonationsSummary: async () => ok(donationsSummary),
  queryProgramRollups: async () => ok([programRollup('p1'), programRollup('p2')]),
  queryOrgRollup: async () => ok(orgRollup),
  ...overrides,
});

// ── Tests ────────────────────────────────────────────────────────────────

describe('fetchPhilStructuredGrounding', () => {
  it('assembles a typed bundle from all five read sources (happy path)', async () => {
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader: makeReader() });

    expect(bundle.nonprofitId).toBe('np-1');
    expect(bundle.programs).toHaveLength(2);
    expect(bundle.grants).toHaveLength(1);
    expect(bundle.donations).toEqual(donationsSummary);
    expect(bundle.programRollups).toHaveLength(2);
    expect(bundle.orgRollup).toEqual(orgRollup);
    expect(bundle.partialErrors).toEqual([]);
    expect(bundle.truncated).toBe(false);
    expect(bundle.counts).toEqual({ programs: 2, grants: 1, programRollups: 2 });
  });

  it('trims and scopes by the provided nonprofit id', async () => {
    let seen = '';
    const reader = makeReader({
      queryPrograms: async (id) => {
        seen = id;
        return ok([program('p1')]);
      },
    });
    const bundle = await fetchPhilStructuredGrounding('  np-7  ', { reader });
    expect(seen).toBe('np-7');
    expect(bundle.nonprofitId).toBe('np-7');
  });

  it('tolerates a single source error: collects it, keeps the others, does not throw', async () => {
    const reader = makeReader({
      queryDonationsSummary: async () => fail<DonationsSummary>('rls denied donations'),
    });
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader });

    expect(bundle.donations).toBeNull();
    expect(bundle.programs).toHaveLength(2);
    expect(bundle.partialErrors).toEqual([
      { source: 'donations', message: 'rls denied donations' },
    ]);
  });

  it('coerces a thrown rejection into a partialErrors entry rather than propagating', async () => {
    const reader = makeReader({
      queryWorkspaceGrants: async () => {
        throw new Error('network down');
      },
    });
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader });

    expect(bundle.grants).toEqual([]);
    expect(bundle.partialErrors).toContainEqual({ source: 'grants', message: 'network down' });
    // Other sources still succeed.
    expect(bundle.programs).toHaveLength(2);
  });

  it('all sources error: returns empty collections + populated partialErrors (RAG fallback)', async () => {
    const reader = makeReader({
      queryPrograms: async () => fail<StructuredProgram[]>('e1'),
      queryWorkspaceGrants: async () => fail<StructuredGrant[]>('e2'),
      queryDonationsSummary: async () => fail<DonationsSummary>('e3'),
      queryProgramRollups: async () => fail<StructuredProgramRollup[]>('e4'),
      queryOrgRollup: async () => fail<StructuredOrgRollup>('e5'),
    });
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader });

    expect(bundle.programs).toEqual([]);
    expect(bundle.grants).toEqual([]);
    expect(bundle.donations).toBeNull();
    expect(bundle.programRollups).toEqual([]);
    expect(bundle.orgRollup).toBeNull();
    expect(bundle.partialErrors).toHaveLength(5);
  });

  it('empty nonprofit id short-circuits to an empty bundle without calling the reader', async () => {
    let called = false;
    const reader = makeReader({
      queryPrograms: async () => {
        called = true;
        return ok([program('p1')]);
      },
    });
    const bundle = await fetchPhilStructuredGrounding('   ', { reader });

    expect(called).toBe(false);
    expect(bundle.nonprofitId).toBe('');
    expect(bundle.programs).toEqual([]);
    expect(bundle.partialErrors).toEqual([
      { source: 'nonprofitId', message: 'missing nonprofit id' },
    ]);
  });

  it('zero programs / grants / donations is valid, not an error', async () => {
    const reader = makeReader({
      queryPrograms: async () => ok<StructuredProgram[]>([]),
      queryWorkspaceGrants: async () => ok<StructuredGrant[]>([]),
      queryProgramRollups: async () => ok<StructuredProgramRollup[]>([]),
    });
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader });

    expect(bundle.programs).toEqual([]);
    expect(bundle.grants).toEqual([]);
    expect(bundle.programRollups).toEqual([]);
    expect(bundle.partialErrors).toEqual([]);
    expect(bundle.truncated).toBe(false);
  });

  it('caps each collection to the limit and reports full counts + truncated flag', async () => {
    const manyPrograms = Array.from({ length: 40 }, (_, i) => program(`p${i}`));
    const manyGrants = Array.from({ length: 40 }, (_, i) => grant(`g${i}`));
    const manyRollups = Array.from({ length: 40 }, (_, i) => programRollup(`p${i}`));
    const reader = makeReader({
      queryPrograms: async () => ok(manyPrograms),
      queryWorkspaceGrants: async () => ok(manyGrants),
      queryProgramRollups: async () => ok(manyRollups),
    });

    const bundle = await fetchPhilStructuredGrounding('np-1', { reader, limit: 5 });
    expect(bundle.programs).toHaveLength(5);
    expect(bundle.grants).toHaveLength(5);
    expect(bundle.programRollups).toHaveLength(5);
    expect(bundle.truncated).toBe(true);
    expect(bundle.counts).toEqual({ programs: 40, grants: 40, programRollups: 40 });
  });

  it('defaults to the documented payload cap when no limit is supplied', async () => {
    const manyPrograms = Array.from(
      { length: PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT + 5 },
      (_, i) => program(`p${i}`),
    );
    const reader = makeReader({ queryPrograms: async () => ok(manyPrograms) });
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader });
    expect(bundle.programs).toHaveLength(PHIL_STRUCTURED_GROUNDING_DEFAULT_LIMIT);
    expect(bundle.truncated).toBe(true);
  });

  it('carries NO donor PII anywhere in the serialized bundle', async () => {
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader: makeReader() });
    const serialized = JSON.stringify(bundle).toLowerCase();

    // Donor-identifying surface that must never leak into a Phil prompt.
    const forbidden = [
      'donor_email',
      'donor_name',
      'donor_id',
      'profile_id',
      'stripe',
      'payment_intent',
      'payment_id',
      'email',
      'first_name',
      'last_name',
      'phone',
      'address',
    ];
    for (const needle of forbidden) {
      expect(serialized).not.toContain(needle);
    }
  });
});

describe('withStructuredGroundingSourceContext', () => {
  it('merges the bundle under the stable key without mutating the input', async () => {
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader: makeReader() });
    const original = { program_workspace: 'prog-9', jobId: 'operating_health' };
    const merged = withStructuredGroundingSourceContext(original, bundle);

    expect(merged.program_workspace).toBe('prog-9');
    expect(merged.jobId).toBe('operating_health');
    expect(merged[PHIL_STRUCTURED_GROUNDING_SOURCE_KEY]).toBe(bundle);
    // Input untouched.
    expect(original).toEqual({ program_workspace: 'prog-9', jobId: 'operating_health' });
    expect(PHIL_STRUCTURED_GROUNDING_SOURCE_KEY in original).toBe(false);
  });

  it('handles null / undefined source context', async () => {
    const bundle = await fetchPhilStructuredGrounding('np-1', { reader: makeReader() });
    const fromNull = withStructuredGroundingSourceContext(null, bundle);
    const fromUndefined = withStructuredGroundingSourceContext(undefined, bundle);

    expect(fromNull[PHIL_STRUCTURED_GROUNDING_SOURCE_KEY]).toBe(bundle);
    expect(fromUndefined[PHIL_STRUCTURED_GROUNDING_SOURCE_KEY]).toBe(bundle);
  });
});
