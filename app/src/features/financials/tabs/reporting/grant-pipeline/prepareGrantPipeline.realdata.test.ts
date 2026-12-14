import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Wave 1 real-data repro (FIN-4).
 *
 * REAL SHAPE (prod, 2026-09-24, smoke org excluded):
 *   nonprofit_grants has 0 rows for every real org (its 1 row is the smoke
 *   org's). Every real org's grant work lives in nonprofit_grant_applications:
 *   6 real rows across 3 orgs, statuses 'in_progress' (3) and 'saved' (3),
 *   amount_requested 100000 / 150000 / 250000 / 60000 / 0 / 0, amount_awarded
 *   NULL on all six, grant_opportunity_id NULL on all six.
 *
 * WHAT THE CODE ASSUMES:
 *   readGrantsAndPrograms reads grantsApi.list (nonprofit_grants) only, so the
 *   Finance > Reporting > Grant pipeline report says "no grants" for an org
 *   with $400,000 in flight. useGrants / calculateGrantStats (the Money In
 *   grants channel and Finance grants figure) read the same empty table.
 *
 * EXISTING TEST THAT IS TOO CLEAN:
 *   grantPipelineModel.test.ts and buildGrantPipelineSnapshot.test.ts hand the
 *   model well-formed nonprofit_grants rows and never exercise the read.
 */

const listGrants = vi.fn();
const listApplications = vi.fn();
const listPrograms = vi.fn();

vi.mock('@api', () => ({
  grantsApi: {
    list: (...args: unknown[]) => listGrants(...args),
    listApplications: (...args: unknown[]) => listApplications(...args),
    listApplicationsEnriched: (...args: unknown[]) => listApplications(...args),
  },
  programsApi: {
    list: (...args: unknown[]) => listPrograms(...args),
  },
}));
vi.mock('@features/artifacts', () => ({}));
vi.mock('@features/funder-report', () => ({ loadReportRequests: vi.fn() }));
vi.mock('@lib/export/reportStandards', () => ({ letterheadFrom: vi.fn() }));
vi.mock('../reportBrand', () => ({ captureBrandForReport: vi.fn(), personLine: vi.fn() }));

import { readGrantsAndPrograms } from './prepareGrantPipeline';

/** The prod application shape, anonymised: no funder, no opportunity, no award. */
const realApplication = (amountRequested: number) => ({
  id: crypto.randomUUID(),
  nonprofit_id: 'org_real',
  grant_opportunity_id: null,
  status: 'in_progress',
  amount_requested: amountRequested,
  amount_awarded: null,
  submitted_date: null,
  decision_date: null,
  reminder_date: '2026-10-05T00:00:00+00:00',
  program_id: null,
  fund_id: null,
  created_at: '2026-08-05T00:00:00+00:00',
});

describe('FIN-4: the grant pipeline report reads the table real orgs actually use', () => {
  beforeEach(() => {
    listGrants.mockReset();
    listApplications.mockReset();
    listPrograms.mockReset();
    // nonprofit_grants: empty for every real org.
    listGrants.mockResolvedValue({ data: [], error: null });
    // nonprofit_grant_applications: the org's real pipeline. The read goes
    // through listApplicationsEnriched (the applications cache key's one
    // select); both mocks answer from the same fixture.
    listApplications.mockResolvedValue({
      data: [realApplication(150000), realApplication(250000)],
      error: null,
    });
    listPrograms.mockResolvedValue({ data: [], error: null });
  });

  it('sees the two in-progress applications worth $400,000', async () => {
    const { grants } = await readGrantsAndPrograms('org_real');

    // Fails today: grants is [] because only nonprofit_grants was read.
    expect(grants).toHaveLength(2);
    expect(grants.map((g) => g.amountRequested)).toEqual([150000, 250000]);
    // No opportunity linked, as in prod: honest placeholders, open status.
    expect(grants[0]).toMatchObject({
      title: 'Untitled application',
      funder: 'Funder not recorded',
      status: 'in_progress',
      deadline: null,
    });
  });

  it('reads a saved application with amount 0 as open with no amount', async () => {
    listApplications.mockResolvedValue({
      data: [{ ...realApplication(0), status: 'saved' }],
      error: null,
    });
    const { grants } = await readGrantsAndPrograms('org_real');
    expect(grants).toHaveLength(1);
    expect(grants[0]).toMatchObject({ status: 'saved', amountRequested: null });
  });

  it('does not count an awarded application twice once it is recorded as a grant', async () => {
    // record_awarded_grant copies an awarded application into nonprofit_grants
    // (status awarded, same program, the awarded amount in amount_requested).
    listGrants.mockResolvedValue({
      data: [
        {
          id: 'g1',
          funder_name: 'Ford',
          status: 'awarded',
          amount_requested: 90000,
          program_id: 'p1',
        },
      ],
      error: null,
    });
    listApplications.mockResolvedValue({
      data: [
        { ...realApplication(100000), status: 'awarded', amount_awarded: 90000, program_id: 'p1' },
        realApplication(250000),
      ],
      error: null,
    });
    const { grants } = await readGrantsAndPrograms('org_real');
    expect(grants.map((g) => g.id)).toEqual(['g1', expect.any(String)]);
    expect(grants[1].amountRequested).toBe(250000);
  });

  it('fails loudly when the applications read fails', async () => {
    listApplications.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(readGrantsAndPrograms('org_real')).rejects.toThrow(/could not be read/);
  });
});
