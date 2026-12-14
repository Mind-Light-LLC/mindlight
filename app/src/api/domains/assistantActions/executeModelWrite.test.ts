import { describe, expect, it, vi, beforeEach } from 'vitest';
import { executeModelWrite } from './executeModelWrite';

const invoke = vi.fn();
vi.mock('@api/client', () => ({
  default: { invoke: (...args: unknown[]) => invoke(...args) },
}));

describe('executeModelWrite', () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it('maps committed:true to an allowed decision and a successful result', async () => {
    invoke.mockResolvedValue({
      data: {
        committed: true,
        allowed: true,
        id: 'evt-1',
        message: 'Event created',
        autonomy: 'full',
        level: 'approve',
      },
      error: null,
    });
    const { decision, result } = await executeModelWrite({
      action: 'event-create',
      nonprofitId: 'np1',
      payload: { name: 'Gala' },
    });
    expect(decision.allowed).toBe(true);
    expect(result?.success).toBe(true);
    expect(result?.data).toEqual({ id: 'evt-1' });
    expect(invoke).toHaveBeenCalledWith(
      'phil',
      expect.objectContaining({ action: 'event-create', nonprofitId: 'np1' }),
    );
  });

  it('fail-closes on a network fault so the execute path drafts', async () => {
    invoke.mockRejectedValue(new Error('offline'));
    const { decision, result } = await executeModelWrite({
      action: 'event-create',
      nonprofitId: 'np1',
      payload: {},
    });
    expect(decision.allowed).toBe(false);
    expect(result).toBeNull();
  });
});
