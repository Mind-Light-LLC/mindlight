import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildKeptGrantRow,
  onboardingDayOneApi,
  toDayOneGrantMatch,
  type DayOneGrantMatch,
} from './onboardingDayOne';

const mocks = vi.hoisted(() => ({ discover: vi.fn() }));
vi.mock('../client', () => ({ api: { supabase: {} } }));
vi.mock('./grants/grantsApi', () => ({ grantsApi: { discoverForNonprofit: mocks.discover } }));

const row = {
  id: 'opp-1',
  title: 'Youth Futures Fund',
  funder_name: 'Rivertown Community Foundation',
  summary: 'Supports after-school programs.',
  amount_min: '5000',
  amount_max: 25000,
  deadline: '2027-02-01T00:00:00+00:00',
  focus_areas: ['Youth Development', 'Education'],
  geographic_focus: ['Oregon'],
  startup_friendly: true,
  similarity: 0.82,
  country_match: true,
  application_url: 'https://rcf.example/apply',
};

describe('toDayOneGrantMatch', () => {
  it('reads the matcher columns that exist and refuses a row that names no grant', () => {
    const match = toDayOneGrantMatch(row);
    expect(match).toMatchObject({
      id: 'opp-1',
      funderName: 'Rivertown Community Foundation',
      amountMin: 5000,
      amountMax: 25000,
      focusAreas: ['Youth Development', 'Education'],
      similarity: 0.82,
      countryMatch: true,
    });
    expect(toDayOneGrantMatch({ ...row, funder_name: null })).toBeNull();
    expect(toDayOneGrantMatch({ ...row, amount_min: 'n/a' })?.amountMin).toBeNull();
  });
});

describe('onboardingDayOneApi', () => {
  beforeEach(() => mocks.discover.mockReset());

  it('asks the matcher for three and returns them in the day-one shape', async () => {
    mocks.discover.mockResolvedValueOnce({ data: [row, { id: 'x' }], error: null });
    const result = await onboardingDayOneApi.matchGrantsForDayOne('np-1');
    expect(mocks.discover).toHaveBeenCalledWith('np-1', { matchCount: 3 });
    expect(result.error).toBeNull();
    expect(result.data.map((m) => m.id)).toEqual(['opp-1']);
  });

  it('returns the matcher error as an Error, not a throw', async () => {
    mocks.discover.mockResolvedValueOnce({ data: null, error: { message: 'rpc down' } });
    const result = await onboardingDayOneApi.matchGrantsForDayOne('np-1');
    expect(result.data).toEqual([]);
    expect(result.error?.message).toContain('rpc down');
  });

  it('inserts kept grants as researching rows without an amount requested', async () => {
    const match = toDayOneGrantMatch(row) as DayOneGrantMatch;
    const select = vi.fn().mockResolvedValue({ data: [{ id: 'g-1' }], error: null });
    const insert = vi.fn(() => ({ select }));
    const client = { from: vi.fn(() => ({ insert })) };
    const result = await onboardingDayOneApi.keepGrants(
      { nonprofitId: 'np-1', grants: [{ match, why: 'Focus: Youth Development.' }] },
      { client, now: () => new Date('2026-10-30T12:00:00Z') },
    );
    expect(result).toEqual({ kept: 1, error: null });
    expect(client.from).toHaveBeenCalledWith('nonprofit_grants');
    const inserted = insert.mock.calls[0][0] as ReturnType<typeof buildKeptGrantRow>[];
    expect(inserted[0]).toMatchObject({
      nonprofit_id: 'np-1',
      funder_name: 'Rivertown Community Foundation',
      grant_name: 'Youth Futures Fund',
      status: 'researching',
      deadline: '2027-02-01T00:00:00+00:00',
      focus_area: 'Youth Development',
    });
    expect('amount_requested' in inserted[0]).toBe(false);
    expect(inserted[0].extracted_data.day_one_keep_v1).toMatchObject({
      opportunity_id: 'opp-1',
      why: 'Focus: Youth Development.',
      kept_at: '2026-10-30T12:00:00.000Z',
    });
  });

  it('surfaces the insert error and writes nothing for an empty keep', async () => {
    const match = toDayOneGrantMatch(row) as DayOneGrantMatch;
    const select = vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } });
    const client = { from: vi.fn(() => ({ insert: vi.fn(() => ({ select })) })) };
    const failed = await onboardingDayOneApi.keepGrants(
      { nonprofitId: 'np-1', grants: [{ match, why: '' }] },
      { client },
    );
    expect(failed.kept).toBe(0);
    expect(failed.error?.message).toBe('denied');
    const empty = await onboardingDayOneApi.keepGrants(
      { nonprofitId: 'np-1', grants: [] },
      { client },
    );
    expect(empty).toEqual({ kept: 0, error: null });
    expect(client.from).toHaveBeenCalledTimes(1);
  });
});
