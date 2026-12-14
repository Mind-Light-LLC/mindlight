/**
 * The six Programs edit tools as `handlers/programs.ts` exposes them: lazily
 * loaded from `programEdits/` and refusing to run before approval. Each
 * handler's own behaviour is tested beside it (programUpdate, programStatus,
 * budgetLines, caseSpine, shared).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programHandlers } from '../programs';
import { programsApi } from '../../../programs';
import api from '@api/client';
import { programEditHandlers } from './index';
import { APPROVAL_REQUIRED } from './shared';

vi.mock('../../../programs', () => ({
  programsApi: { list: vi.fn(), update: vi.fn(), enrollPerson: vi.fn(), recordService: vi.fn() },
}));
vi.mock('../../../grants', () => ({ grantsApi: { queryGoals: vi.fn() } }));
vi.mock('@api/client', () => ({
  default: { query: vi.fn(), create: vi.fn(), updateWhere: vi.fn() },
}));

const NP = 'np-1';
const PROGRAM = { id: 'p1', nonprofit_id: NP, name: 'Tutoring', status: 'active' };

beforeEach(() => vi.clearAllMocks());

describe('Programs edit tools in the handler registry', () => {
  it('exposes exactly the edit tools the module defines', () => {
    for (const name of Object.keys(programEditHandlers)) {
      expect(typeof programHandlers[name], `${name} is registered`).toBe('function');
    }
    const registered = Object.keys(programHandlers).filter((n) => n.includes('_'));
    expect(registered.sort()).toEqual(Object.keys(programEditHandlers).sort());
  });

  it.each([
    ['program_update', { program_id: 'p1', name: 'Homework Club' }],
    ['program_set_status', { program_id: 'p1', status: 'paused' }],
    ['program_budget_line_add', { program_id: 'p1', planned_amount: 100 }],
    ['program_budget_line_update', { line_item_id: 'l1', planned_amount: 100 }],
    ['program_enroll_person', { program_id: 'p1', person_id: 'person-1' }],
    ['program_record_service', { enrollment_id: 'e1', service_id: 's1' }],
  ])('%s refuses without the approve flag and touches nothing', async (name, payload) => {
    const out = await programHandlers[name](payload, NP);
    expect(out).toEqual({ success: false, data: null, message: APPROVAL_REQUIRED });
    expect(programsApi.list).not.toHaveBeenCalled();
    expect(programsApi.update).not.toHaveBeenCalled();
    expect(programsApi.enrollPerson).not.toHaveBeenCalled();
    expect(programsApi.recordService).not.toHaveBeenCalled();
    expect(api.query).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
    expect(api.updateWhere).not.toHaveBeenCalled();
  });

  it('runs an approved edit through the lazily loaded module', async () => {
    vi.mocked(programsApi.list).mockResolvedValue({
      data: { programs: [PROGRAM] },
      error: null,
    } as never);
    vi.mocked(programsApi.update).mockResolvedValue({
      data: { program: { ...PROGRAM, status: 'paused' } },
      error: null,
    } as never);
    const out = await programHandlers.program_set_status(
      { executeImmediately: true, program_id: 'p1', status: 'paused' },
      NP,
    );
    expect(out.success).toBe(true);
    expect(programsApi.update).toHaveBeenCalledWith(NP, 'p1', { status: 'paused' });
  });
});
