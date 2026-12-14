import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authorizeModelWrite } from './authorizeModelWrite';

const invokeMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: { invoke: invokeMock },
}));

describe('authorizeModelWrite', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('returns the server decision when allowed', async () => {
    invokeMock.mockResolvedValue({
      data: {
        allowed: true,
        writeAction: 'event-create',
        actor: 'model',
        level: 'approve',
        autonomy: 'full',
        reason: null,
        message: '',
      },
      error: null,
    });
    const d = await authorizeModelWrite({ action: 'event-create', nonprofitId: 'np-1' });
    expect(d.allowed).toBe(true);
    expect(d.autonomy).toBe('full');
    expect(invokeMock).toHaveBeenCalledWith('phil', {
      action: 'authorize_write',
      writeAction: 'event-create',
      nonprofitId: 'np-1',
    });
  });

  it('fails closed on a transport error', async () => {
    invokeMock.mockResolvedValue({ data: null, error: new Error('offline') });
    const d = await authorizeModelWrite({ action: 'event-create', nonprofitId: 'np-1' });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe('gate_unavailable');
    expect(d.autonomy).toBe('ask');
  });

  it('fails closed when the body is not an allow', async () => {
    invokeMock.mockResolvedValue({
      data: { allowed: false, reason: 'autonomy_forbids_model_commit' },
      error: null,
    });
    const d = await authorizeModelWrite({ action: 'event-create', nonprofitId: 'np-1' });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe('autonomy_forbids_model_commit');
  });
});
