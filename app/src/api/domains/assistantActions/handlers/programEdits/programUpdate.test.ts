import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programsApi } from '../../../programs';
import { buildProgramPatch, updateProgram } from './programUpdate';
import { APPROVAL_REQUIRED, STALE_REFUSAL } from './shared';

vi.mock('../../../programs', () => ({ programsApi: { list: vi.fn(), update: vi.fn() } }));

const NP = 'np-1';
const PROGRAM = {
  id: 'p1',
  nonprofit_id: NP,
  name: 'Tutoring',
  status: 'active',
  description: null,
};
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

describe('buildProgramPatch', () => {
  it('trims text, clears blanks and ignores keys it does not edit', () => {
    const patch = buildProgramPatch({ name: ' Homework Club ', description: '', status: 'paused' });
    expect(patch).toEqual({ name: 'Homework Club', description: null });
  });

  it('refuses a blank name, a bad date and an empty edit', () => {
    expect(buildProgramPatch({ name: '  ' })).toBe('The program name cannot be blank.');
    expect(buildProgramPatch({ start_date: '2026-02-30' })).toBe('That start date does not exist.');
    expect(buildProgramPatch({})).toBe('Nothing to change: no new value was given.');
  });
});

describe('program_update', () => {
  it('refuses without the approve flag and touches nothing', async () => {
    const out = await updateProgram({ program_id: 'p1', name: 'X' }, NP);
    expect(out.message).toBe(APPROVAL_REQUIRED);
    expect(programsApi.list).not.toHaveBeenCalled();
    expect(programsApi.update).not.toHaveBeenCalled();
  });

  it('writes through the manage-programs door, scoped to the org', async () => {
    const out = await updateProgram(
      { ...APPROVED, name: 'Homework Club', ...fromOk({ name: 'Tutoring' }) },
      NP,
    );
    expect(out.success).toBe(true);
    expect(out.message).toContain('Homework Club');
    expect(programsApi.list).toHaveBeenCalledWith(NP);
    expect(programsApi.update).toHaveBeenCalledWith(NP, 'p1', { name: 'Homework Club' });
  });

  it('refuses a stale from and writes nothing', async () => {
    const out = await updateProgram(
      { ...APPROVED, name: 'Homework Club', ...fromOk({ name: 'Mentoring' }) },
      NP,
    );
    expect(out).toEqual({ success: false, data: null, message: STALE_REFUSAL });
    expect(programsApi.update).not.toHaveBeenCalled();
  });

  it('refuses another org program and reports a save that did not land', async () => {
    const other = await updateProgram({ ...APPROVED, program_id: 'p-other', name: 'X' }, NP);
    expect(other.success).toBe(false);
    expect(programsApi.update).not.toHaveBeenCalled();

    vi.mocked(programsApi.update).mockResolvedValue({
      data: { program: PROGRAM },
      error: null,
    } as never);
    const unsaved = await updateProgram({ ...APPROVED, name: 'X' }, NP);
    expect(unsaved.success).toBe(false);
    expect(unsaved.message).toContain('did not take the change');
  });
});
