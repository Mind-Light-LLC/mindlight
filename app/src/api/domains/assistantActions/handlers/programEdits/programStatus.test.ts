import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programsApi } from '../../../programs';
import { setProgramStatus } from './programStatus';
import { APPROVAL_REQUIRED, STALE_REFUSAL } from './shared';

vi.mock('../../../programs', () => ({ programsApi: { list: vi.fn(), update: vi.fn() } }));

const NP = 'np-1';
const PROGRAM = { id: 'p1', nonprofit_id: NP, name: 'Tutoring', status: 'active' };
const APPROVED = { executeImmediately: true, program_id: 'p1' };
const fromOk = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(programsApi.list).mockResolvedValue({
    data: { programs: [PROGRAM] },
    error: null,
  } as never);
  const update = async (_np: string, _id: string, patch: Record<string, unknown>) => ({
    data: { program: { ...PROGRAM, ...patch } },
    error: null,
  });
  vi.mocked(programsApi.update).mockImplementation(update as never);
});

describe('program_set_status', () => {
  it('refuses without the approve flag and touches nothing', async () => {
    const out = await setProgramStatus({ program_id: 'p1', status: 'paused' }, NP);
    expect(out.message).toBe(APPROVAL_REQUIRED);
    expect(programsApi.list).not.toHaveBeenCalled();
  });

  it('pauses through the manage-programs door, scoped to the org', async () => {
    const out = await setProgramStatus(
      { ...APPROVED, status: 'paused', ...fromOk({ status: 'active' }) },
      NP,
    );
    expect(out.success).toBe(true);
    expect(out.message).toContain('paused');
    expect(programsApi.list).toHaveBeenCalledWith(NP);
    expect(programsApi.update).toHaveBeenCalledWith(NP, 'p1', { status: 'paused' });
  });

  it('refuses a stale from and writes nothing', async () => {
    const out = await setProgramStatus(
      { ...APPROVED, status: 'paused', ...fromOk({ status: 'planning' }) },
      NP,
    );
    expect(out).toEqual({ success: false, data: null, message: STALE_REFUSAL });
    expect(programsApi.update).not.toHaveBeenCalled();
  });

  it('refuses archived and any status the picker does not offer', async () => {
    for (const status of ['archived', 'completed', 'gone', '']) {
      const out = await setProgramStatus({ ...APPROVED, status }, NP);
      expect(out.success).toBe(false);
    }
    expect(programsApi.update).not.toHaveBeenCalled();
  });
});
