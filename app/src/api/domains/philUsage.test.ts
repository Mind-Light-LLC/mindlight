import { beforeEach, describe, expect, it, vi } from 'vitest';

const inSpy = vi.fn();
const eqSpy = vi.fn();
const orderSpy = vi.fn();
const limitSpy = vi.fn();
const selectSpy = vi.fn();
const fromSpy = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => fromSpy(table),
    },
  },
}));

import { philUsageApi, PHIL_TURN_AUDIT_ACTIONS } from './philUsage';

describe('philUsageApi.listRecentPhilTurns', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitSpy.mockResolvedValue({
      data: [
        {
          id: 'turn-1',
          created_at: '2026-11-12T22:00:00Z',
          status: 'CLEARED',
          metadata: {
            model: 'claude-sonnet-5-5',
            tokens: { prompt: 120, completion: 40, total: 160 },
          },
        },
      ],
      error: null,
    });
    orderSpy.mockReturnValue({ limit: limitSpy });
    inSpy.mockReturnValue({ order: orderSpy });
    eqSpy.mockReturnValue({ in: inSpy });
    selectSpy.mockReturnValue({ eq: eqSpy });
    fromSpy.mockReturnValue({ select: selectSpy });
  });

  it('queries both canonical phil.turn and legacy phil.v3.turn audit actions', async () => {
    expect(PHIL_TURN_AUDIT_ACTIONS).toEqual(['phil.turn', 'phil.v3.turn']);

    const res = await philUsageApi.listRecentPhilTurns({ nonprofitId: 'np-1', limit: 25 });

    expect(fromSpy).toHaveBeenCalledWith('audit_logs');
    expect(selectSpy).toHaveBeenCalledWith('id, created_at, status, metadata');
    expect(eqSpy).toHaveBeenCalledWith('nonprofit_id', 'np-1');
    expect(inSpy).toHaveBeenCalledWith('action', ['phil.turn', 'phil.v3.turn']);
    expect(limitSpy).toHaveBeenCalledWith(25);
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.data?.[0]?.id).toBe('turn-1');
  });
});
