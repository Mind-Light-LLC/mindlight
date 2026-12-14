import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveBound } from '../../client/queryBounds';
import {
  DONATION_SUMMARY_COLUMNS,
  queryPrograms,
  queryWorkspaceGrants,
  queryDonationsSummary,
  queryProgramRollups,
  queryOrgRollup,
} from './structuredQuery';

vi.mock('@api/client', () => ({
  default: {
    query: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as unknown as { query: ReturnType<typeof vi.fn> };

/**
 * Run the builder callback that a code-under-test handed to `api.query` against
 * a chainable spy, so tests can assert the exact table, selected columns, and
 * `eq` scoping without a live PostgREST client.
 */
type CapturedBuilder = {
  table: string;
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
};

function captureLastQuery(): CapturedBuilder {
  const calls = api.query.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  const [table, builderFn] = calls[calls.length - 1] as [string, (q: unknown) => unknown];
  const spy: CapturedBuilder = {
    table,
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
  };
  builderFn(spy);
  return spy;
}

/** Find the builder spy for a specific table among all api.query calls. */
function captureQueryForTable(table: string): CapturedBuilder {
  const calls = api.query.mock.calls;
  const match = calls.find((c) => c[0] === table) as [string, (q: unknown) => unknown] | undefined;
  expect(match, `expected an api.query call for ${table}`).toBeTruthy();
  const spy: CapturedBuilder = {
    table,
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
  };
  match![1](spy);
  return spy;
}

const NP = 'np-1';

// The donor-identifying / free-text fields that must never appear in a select.
const FORBIDDEN_DONATION_FIELDS = [
  'donor_email',
  'donor_name',
  'donor_id',
  'profile_id',
  'stripe_payment_intent_id',
  'stripe_charge_id',
  'crm_contact_id',
  'lgl_constituent_id',
  'lgl_gift_id',
  'salesforce_contact_id',
  'salesforce_opportunity_id',
  'check_number',
  'tribute_name',
  'message',
  'note',
  'raw_data',
  'appeal',
  'impact_message',
];

describe('structuredQuery', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('queryPrograms', () => {
    it('selects explicit program columns scoped by nonprofit_id', async () => {
      api.query.mockResolvedValueOnce({ data: [], error: null });
      await queryPrograms(NP);

      expect(api.query).toHaveBeenCalledWith('nonprofit_programs', expect.any(Function));
      const q = captureLastQuery();
      expect(q.select).toHaveBeenCalledTimes(1);
      const cols = q.select.mock.calls[0][0] as string;
      expect(cols).not.toContain('*');
      expect(cols).toContain('budget');
      expect(cols).toContain('status');
      expect(cols).toContain('beneficiaries_served');
      expect(q.eq).toHaveBeenCalledWith('nonprofit_id', NP);
    });

    it('maps rows to StructuredProgram (category -> focusArea)', async () => {
      api.query.mockResolvedValueOnce({
        data: [
          {
            id: 'p1',
            nonprofit_id: NP,
            name: 'After School',
            status: 'active',
            budget: 5000,
            category: 'education',
            start_date: '2026-01-01',
            beneficiaries_served: 42,
          },
        ],
        error: null,
      });
      const result = await queryPrograms(NP);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([
        {
          id: 'p1',
          nonprofitId: NP,
          name: 'After School',
          status: 'active',
          budget: 5000,
          focusArea: 'education',
          startDate: '2026-01-01',
          beneficiariesServed: 42,
        },
      ]);
    });

    it('returns empty array (not null) when no programs exist', async () => {
      api.query.mockResolvedValueOnce({ data: [], error: null });
      const result = await queryPrograms(NP);
      expect(result.data).toEqual([]);
      expect(result.error).toBeNull();
    });

    it('passes the query error through (data null, error set)', async () => {
      const err = new Error('rls denied');
      api.query.mockResolvedValueOnce({ data: [], error: err });
      const result = await queryPrograms(NP);
      expect(result.data).toBeNull();
      expect(result.error).toBe(err);
    });
  });

  describe('queryWorkspaceGrants', () => {
    it('selects explicit grant columns and never free-text blobs', async () => {
      api.query.mockResolvedValueOnce({ data: [], error: null });
      await queryWorkspaceGrants(NP);

      expect(api.query).toHaveBeenCalledWith('nonprofit_grant_applications', expect.any(Function));
      const q = captureLastQuery();
      const cols = q.select.mock.calls[0][0] as string;
      expect(cols).not.toContain('*');
      expect(cols).toContain('amount_requested');
      expect(cols).toContain('deadline');
      // free-text blobs that can carry incidental PII must not be selected
      for (const field of ['content', 'notes', 'extracted_data', 'raw_data']) {
        expect(cols).not.toContain(field);
      }
      expect(q.eq).toHaveBeenCalledWith('nonprofit_id', NP);
    });

    it('reads the applications table, never the empty nonprofit_grants table', async () => {
      // nonprofit_grants has never held a row on production. Reading it made
      // the Home briefing counts, the trail graph, and Phil's record retrieval
      // report an empty pipeline for every organisation.
      api.query.mockResolvedValueOnce({ data: [], error: null });
      await queryWorkspaceGrants(NP);

      const tables = api.query.mock.calls.map((call: unknown[]) => call[0]);
      expect(tables).toContain('nonprofit_grant_applications');
      expect(tables).not.toContain('nonprofit_grants');
    });

    it('maps rows to StructuredGrant, lifting funder and deadline off the join', async () => {
      api.query.mockResolvedValueOnce({
        data: [
          {
            id: 'g1',
            nonprofit_id: NP,
            status: 'in_progress',
            amount_requested: 25000,
            grant_opportunity: {
              title: 'Capacity Grant',
              funder_name: 'Acme Foundation',
              deadline: '2026-06-01',
            },
          },
        ],
        error: null,
      });
      const result = await queryWorkspaceGrants(NP);
      expect(result.data).toEqual([
        {
          id: 'g1',
          nonprofitId: NP,
          title: 'Capacity Grant',
          grantName: 'Capacity Grant',
          funderName: 'Acme Foundation',
          status: 'in_progress',
          amountRequested: 25000,
          deadline: '2026-06-01',
          focusArea: null,
        },
      ]);
    });
  });

  describe('queryDonationsSummary (PII guard)', () => {
    it('exported column constant contains none of the forbidden donor fields', () => {
      const cols = (DONATION_SUMMARY_COLUMNS as string).split(',').map((c) => c.trim());
      expect(cols).not.toContain('*');
      for (const field of FORBIDDEN_DONATION_FIELDS) {
        expect(cols).not.toContain(field);
      }
      // only the intended non-PII dimensions are present
      expect(cols.sort()).toEqual(
        [
          'amount',
          'created_at',
          'currency',
          'is_recurring',
          'program_id',
          'received_date',
          'status',
        ].sort(),
      );
    });

    it('selects only the non-PII column list, scoped by nonprofit_id, with an unbounded rollup reason', async () => {
      api.query.mockResolvedValueOnce({ data: [], error: null });
      await queryDonationsSummary(NP);

      expect(api.query).toHaveBeenCalledWith(
        'donations',
        expect.any(Function),
        expect.objectContaining({ unbounded: expect.any(String) }),
      );
      const passedOptions = api.query.mock.calls[0][2] as { unbounded?: string };
      expect(resolveBound(passedOptions).limit).toBeNull();
      const q = captureLastQuery();
      const cols = q.select.mock.calls[0][0] as string;
      expect(cols).toBe(DONATION_SUMMARY_COLUMNS);
      expect(cols).not.toContain('*');
      for (const field of FORBIDDEN_DONATION_FIELDS) {
        expect(cols).not.toContain(field);
      }
      expect(q.eq).toHaveBeenCalledWith('nonprofit_id', NP);
    });
  });

  describe('queryDonationsSummary (aggregation)', () => {
    it('returns zeroed aggregate (not null) when no donations exist', async () => {
      api.query.mockResolvedValueOnce({ data: [], error: null });
      const result = await queryDonationsSummary(NP);
      expect(result.error).toBeNull();
      expect(result.data).toEqual({
        totalCount: 0,
        completedCount: 0,
        completedSum: 0,
        last90dCount: 0,
        last90dSum: 0,
        mixedCurrency: false,
        currencies: [],
        byProgram: [],
      });
    });

    it('counts all donations but sums only completed; nulls treated as 0', async () => {
      const recent = new Date().toISOString();
      api.query.mockResolvedValueOnce({
        data: [
          {
            amount: 100,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: 'p1',
            is_recurring: false,
          },
          {
            amount: 50,
            currency: 'USD',
            status: 'pending',
            received_date: recent,
            created_at: recent,
            program_id: 'p1',
            is_recurring: false,
          },
          {
            amount: null,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
        ],
        error: null,
      });
      const result = await queryDonationsSummary(NP);
      expect(result.data?.totalCount).toBe(3);
      expect(result.data?.completedCount).toBe(2);
      expect(result.data?.completedSum).toBe(100);
    });

    it('excludes donations older than 90 days from the 90d window', async () => {
      const recent = new Date().toISOString();
      const old = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000).toISOString();
      api.query.mockResolvedValueOnce({
        data: [
          {
            amount: 100,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
          {
            amount: 300,
            currency: 'USD',
            status: 'completed',
            received_date: old,
            created_at: old,
            program_id: null,
            is_recurring: false,
          },
        ],
        error: null,
      });
      const result = await queryDonationsSummary(NP);
      expect(result.data?.completedCount).toBe(2);
      expect(result.data?.completedSum).toBe(400);
      expect(result.data?.last90dCount).toBe(1);
      expect(result.data?.last90dSum).toBe(100);
    });

    it('aggregates completed donations by program_id, ignoring null program_id', async () => {
      const recent = new Date().toISOString();
      api.query.mockResolvedValueOnce({
        data: [
          {
            amount: 100,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: 'p1',
            is_recurring: false,
          },
          {
            amount: 25,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: 'p1',
            is_recurring: false,
          },
          {
            amount: 999,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
        ],
        error: null,
      });
      const result = await queryDonationsSummary(NP);
      expect(result.data?.byProgram).toEqual([
        { programId: 'p1', completedCount: 2, completedSum: 125 },
      ]);
    });

    it('flags mixed currency and does not silently merge a single currency', async () => {
      const recent = new Date().toISOString();
      api.query.mockResolvedValueOnce({
        data: [
          {
            amount: 100,
            currency: 'USD',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
          {
            amount: 80,
            currency: 'eur',
            status: 'completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
        ],
        error: null,
      });
      const result = await queryDonationsSummary(NP);
      expect(result.data?.mixedCurrency).toBe(true);
      expect(result.data?.currencies).toEqual(['EUR', 'USD']);
    });

    it('case-insensitive completed status match (Completed)', async () => {
      const recent = new Date().toISOString();
      api.query.mockResolvedValueOnce({
        data: [
          {
            amount: 10,
            currency: 'USD',
            status: 'Completed',
            received_date: recent,
            created_at: recent,
            program_id: null,
            is_recurring: false,
          },
        ],
        error: null,
      });
      const result = await queryDonationsSummary(NP);
      expect(result.data?.completedCount).toBe(1);
    });

    it('aggregates past DEFAULT_MAX_ROWS (1,000) without silently truncating revenue or donor rollups', async () => {
      const recent = new Date().toISOString();
      const largeCorpus = Array.from({ length: 1250 }, (_, idx) => ({
        amount: 20,
        currency: 'USD',
        status: 'completed',
        received_date: recent,
        created_at: recent,
        program_id: idx < 1000 ? 'p1' : 'p2',
        is_recurring: false,
      }));
      api.query.mockResolvedValueOnce({ data: largeCorpus, error: null });

      const result = await queryDonationsSummary(NP);

      expect(api.query).toHaveBeenCalledWith(
        'donations',
        expect.any(Function),
        expect.objectContaining({ unbounded: expect.stringMatching(/\S/) }),
      );
      expect(result.error).toBeNull();
      expect(result.data?.totalCount).toBe(1250);
      expect(result.data?.completedCount).toBe(1250);
      expect(result.data?.completedSum).toBe(25000);
      expect(result.data?.last90dCount).toBe(1250);
      expect(result.data?.last90dSum).toBe(25000);
      expect(result.data?.byProgram).toEqual([
        { programId: 'p1', completedCount: 1000, completedSum: 20000 },
        { programId: 'p2', completedCount: 250, completedSum: 5000 },
      ]);
    });
  });

  describe('queryProgramRollups', () => {
    it('populates donation-derived fields and zeroes grant-derived fields (FK pending)', async () => {
      const recent = new Date().toISOString();
      // 1st call: programs; 2nd call: donations
      api.query
        .mockResolvedValueOnce({
          data: [
            {
              id: 'p1',
              nonprofit_id: NP,
              name: 'Prog',
              status: 'active',
              budget: null,
              category: null,
              start_date: null,
              beneficiaries_served: null,
            },
          ],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [
            {
              amount: 200,
              currency: 'USD',
              status: 'completed',
              received_date: recent,
              created_at: recent,
              program_id: 'p1',
              is_recurring: false,
            },
          ],
          error: null,
        });

      const result = await queryProgramRollups(NP);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([
        {
          programId: 'p1',
          grantApplicationsOpen: 0,
          grantApplicationsAwarded: 0,
          amountRequestedOpenSum: 0,
          amountAwardedSum: 0,
          linkedCampaigns: 0,
          donationsCompletedCount: 1,
          donationsCompletedSum: 200,
          upcomingEvents60d: 0,
          teamAssignmentsActive: 0,
        },
      ]);
    });

    it('propagates a programs query error without calling donations', async () => {
      const err = new Error('programs failed');
      api.query.mockResolvedValueOnce({ data: [], error: err });
      const result = await queryProgramRollups(NP);
      expect(result.data).toBeNull();
      expect(result.error).toBe(err);
      expect(api.query).toHaveBeenCalledTimes(1);
    });
  });

  describe('queryOrgRollup', () => {
    it('derives active programs, open/awarded grants, and 90d donations', async () => {
      const recent = new Date().toISOString();
      // Promise.all order: programs, grants, donations
      api.query.mockImplementation((table: string) => {
        if (table === 'nonprofit_programs') {
          return Promise.resolve({
            data: [
              {
                id: 'p1',
                nonprofit_id: NP,
                name: 'A',
                status: 'active',
                budget: null,
                category: null,
                start_date: null,
                beneficiaries_served: null,
              },
              {
                id: 'p2',
                nonprofit_id: NP,
                name: 'B',
                status: 'archived',
                budget: null,
                category: null,
                start_date: null,
                beneficiaries_served: null,
              },
            ],
            error: null,
          });
        }
        if (table === 'nonprofit_grant_applications') {
          return Promise.resolve({
            data: [
              {
                id: 'g1',
                nonprofit_id: NP,
                title: null,
                grant_name: null,
                funder_name: 'F',
                status: 'awarded',
                amount_requested: null,
                deadline: null,
                focus_area: null,
              },
              {
                id: 'g2',
                nonprofit_id: NP,
                title: null,
                grant_name: null,
                funder_name: 'F',
                status: 'submitted',
                amount_requested: null,
                deadline: null,
                focus_area: null,
              },
              {
                id: 'g3',
                nonprofit_id: NP,
                title: null,
                grant_name: null,
                funder_name: 'F',
                status: 'declined',
                amount_requested: null,
                deadline: null,
                focus_area: null,
              },
            ],
            error: null,
          });
        }
        return Promise.resolve({
          data: [
            {
              amount: 75,
              currency: 'USD',
              status: 'completed',
              received_date: recent,
              created_at: recent,
              program_id: null,
              is_recurring: false,
            },
          ],
          error: null,
        });
      });

      const result = await queryOrgRollup(NP);
      expect(result.error).toBeNull();
      expect(result.data).toEqual({
        activePrograms: 1,
        openGrantApplications: 1,
        awardedGrantApplications: 1,
        donations90dCount: 1,
        donations90dSum: 75,
        upcomingEvents30d: 0,
        mixedCurrency: false,
      });
    });

    it('treats unknown / empty grant status as neither open nor awarded', async () => {
      api.query.mockImplementation((table: string) => {
        if (table === 'nonprofit_programs') return Promise.resolve({ data: [], error: null });
        if (table === 'nonprofit_grant_applications') {
          return Promise.resolve({
            data: [
              {
                id: 'g1',
                nonprofit_id: NP,
                title: null,
                grant_name: null,
                funder_name: 'F',
                status: null,
                amount_requested: null,
                deadline: null,
                focus_area: null,
              },
              {
                id: 'g2',
                nonprofit_id: NP,
                title: null,
                grant_name: null,
                funder_name: 'F',
                status: '   ',
                amount_requested: null,
                deadline: null,
                focus_area: null,
              },
            ],
            error: null,
          });
        }
        return Promise.resolve({ data: [], error: null });
      });

      const result = await queryOrgRollup(NP);
      expect(result.data?.openGrantApplications).toBe(0);
      expect(result.data?.awardedGrantApplications).toBe(0);
    });

    it('propagates the first error from the parallel reads', async () => {
      const err = new Error('grants failed');
      api.query.mockImplementation((table: string) => {
        if (table === 'nonprofit_grant_applications')
          return Promise.resolve({ data: [], error: err });
        return Promise.resolve({ data: [], error: null });
      });
      const result = await queryOrgRollup(NP);
      expect(result.data).toBeNull();
      expect(result.error).toBe(err);
    });
  });

  describe('shared scoping', () => {
    it('every read filters by nonprofit_id', async () => {
      api.query.mockResolvedValue({ data: [], error: null });
      await queryPrograms(NP);
      await queryWorkspaceGrants(NP);
      await queryDonationsSummary(NP);

      for (const table of ['nonprofit_programs', 'nonprofit_grant_applications', 'donations']) {
        const q = captureQueryForTable(table);
        expect(q.eq).toHaveBeenCalledWith('nonprofit_id', NP);
      }
    });
  });
});
