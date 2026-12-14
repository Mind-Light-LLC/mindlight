import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getDataCensus } from './dataCensus';

vi.mock('@api/client', () => ({
  default: {
    query: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('getDataCensus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Restore console.error so tests don't clutter the output when testing errors
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('returns null if nonprofitId is missing', async () => {
    const result = await getDataCensus('');
    expect(result).toBeNull();
    expect(api.query).not.toHaveBeenCalled();
  });

  it('fetches census data from multiple tables', async () => {
    // We have 7 queries in Promise.all. Mock them to return different counts
    api.query
      .mockResolvedValueOnce({ count: 5 }) // events
      .mockResolvedValueOnce({ count: 10 }) // donors
      .mockResolvedValueOnce({ count: 0 }) // financials
      .mockResolvedValueOnce({ count: 2 }) // grants
      .mockResolvedValueOnce({ count: undefined }) // team (tests fallback to 0)
      .mockResolvedValueOnce({ count: 1 }) // campaigns
      .mockResolvedValueOnce({ count: 3 }); // programs

    const result = await getDataCensus('np-1');

    expect(api.query).toHaveBeenCalledTimes(7);

    // Spot check the structure of the returned object
    expect(result).toBeDefined();
    if (result) {
      expect(result.events.count).toBe(5);
      expect(result.events.hasData).toBe(true);

      expect(result.financials.count).toBe(0);
      expect(result.financials.hasData).toBe(false);

      expect(result.team.count).toBe(0);
      expect(result.team.hasData).toBe(false);

      expect(result.timestamp).toBeDefined();
    }
  });

  it('returns null and logs error if any query throws', async () => {
    api.query.mockRejectedValueOnce(new Error('DB Error'));

    const result = await getDataCensus('np-1');

    expect(console.error).toHaveBeenCalledWith(
      '[DataCensus] Error fetching census:',
      expect.any(Error),
    );
    expect(result).toBeNull();
  });
});
