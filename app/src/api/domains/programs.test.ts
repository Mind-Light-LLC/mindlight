import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programsApi, resolveProgramQueryScope } from './programs';
import { DASHBOARD_ENTITY_CREATED_EVENT } from './entityCreation';

vi.mock('./nonprofits', () => ({
  managePrograms: vi.fn(),
}));

vi.mock('../client', () => ({
  default: {
    query: vi.fn(),
    rpc: vi.fn(),
    supabase: {
      auth: {
        getUser: vi.fn(),
      },
    },
  },
}));

import originalApi from '@api/client';
import { managePrograms as originalManagePrograms } from './nonprofits';

interface MockApiShape {
  query: ReturnType<typeof vi.fn>;
  rpc: ReturnType<typeof vi.fn>;
  supabase: {
    auth: {
      getUser: ReturnType<typeof vi.fn>;
    };
  };
}

const api = originalApi as unknown as MockApiShape;
const managePrograms = vi.mocked(originalManagePrograms);

function createQueryRecorder(rows: Array<Record<string, unknown>> = []) {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const builder = {
    select: (...args: unknown[]) => {
      calls.push({ op: 'select', args });
      return builder;
    },
    eq: (...args: unknown[]) => {
      calls.push({ op: 'eq', args });
      return builder;
    },
    in: (...args: unknown[]) => {
      calls.push({ op: 'in', args });
      return builder;
    },
    order: (...args: unknown[]) => {
      calls.push({ op: 'order', args });
      return builder;
    },
    limit: (...args: unknown[]) => {
      calls.push({ op: 'limit', args });
      return builder;
    },
  };
  api.query.mockImplementation(
    async (_table: string, build: (q: typeof builder) => typeof builder) => {
      build(builder);
      return { data: rows, error: null, count: rows.length, hasMore: false };
    },
  );
  return calls;
}

describe('programsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-2' } },
      error: null,
    });
  });

  describe('list and ownProgramOnly query boundary', () => {
    it('preserves backward-compatible org-wide reads when scope is omitted or staff/admin', async () => {
      const calls = createQueryRecorder([{ id: 'prog-1', nonprofit_id: 'np-1', name: 'Pantry' }]);
      const unoped = await programsApi.list('np-1');
      expect(unoped.data.programs).toHaveLength(1);
      expect(calls.find((c) => c.op === 'eq')?.args).toEqual(['nonprofit_id', 'np-1']);
      expect(calls.find((c) => c.op === 'in')).toBeUndefined();

      for (const role of ['owner', 'admin', 'staff', 'case_manager']) {
        const roleCalls = createQueryRecorder([{ id: 'prog-1', nonprofit_id: 'np-1' }]);
        const res = await programsApi.list('np-1', { role, assignedProgramIds: [] });
        expect(res.data.programs).toHaveLength(1);
        expect(roleCalls.find((c) => c.op === 'in')).toBeUndefined();
      }
    });

    it('applies .in(id, assignedProgramIds) at the server query boundary for volunteer and intern seats', async () => {
      for (const role of ['volunteer', 'intern']) {
        const calls = createQueryRecorder([{ id: 'prog-2', nonprofit_id: 'np-1' }]);
        const res = await programsApi.list('np-1', {
          role,
          assignedProgramIds: [' prog-2 ', 'prog-3', 'prog-2', ''],
        });
        expect(res.data.programs).toEqual([{ id: 'prog-2', nonprofit_id: 'np-1' }]);
        expect(api.query).toHaveBeenCalledWith('nonprofit_programs', expect.any(Function));
        expect(calls.find((c) => c.op === 'eq')?.args).toEqual(['nonprofit_id', 'np-1']);
        expect(calls.find((c) => c.op === 'in')?.args).toEqual(['id', ['prog-2', 'prog-3']]);
      }
    });

    it('returns [] without querying all org programs when volunteer/intern assignedProgramIds is empty', async () => {
      createQueryRecorder([{ id: 'prog-1', nonprofit_id: 'np-1' }]);
      for (const scope of [
        { role: 'volunteer', assignedProgramIds: [] },
        { role: 'intern' },
        { ownProgramOnly: true, assignedProgramIds: [] },
        { assignedProgramIds: [] },
      ]) {
        const res = await programsApi.list('np-1', scope);
        expect(res).toEqual({ data: { programs: [] }, error: null });
      }
      expect(api.query).not.toHaveBeenCalled();
    });

    it('fails closed without querying when role is donor, empty, null, or unrecognized', async () => {
      createQueryRecorder([{ id: 'prog-1', nonprofit_id: 'np-1' }]);
      for (const role of ['donor', '', '   ', null, 'unknown_guest']) {
        expect(resolveProgramQueryScope({ role, assignedProgramIds: ['prog-1'] })).toEqual({
          mode: 'denied',
        });
        const res = await programsApi.list('np-1', { role, assignedProgramIds: ['prog-1'] });
        expect(res).toEqual({ data: { programs: [] }, error: null });
      }
      expect(api.query).not.toHaveBeenCalled();
    });
  });

  it('creates programs with creator attribution and emits a dashboard refresh event', async () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    managePrograms.mockResolvedValue({
      data: {
        program: {
          id: 'program-1',
          nonprofit_id: 'np-2',
          name: 'After School Program',
        },
      },
      error: null,
    });

    await programsApi.create('np-2', { name: 'After School Program', status: 'active' });

    expect(managePrograms).toHaveBeenCalledWith({
      programAction: 'create',
      nonprofitId: 'np-2',
      data: expect.objectContaining({
        name: 'After School Program',
        status: 'active',
        created_by: 'user-2',
      }),
    });

    expect(
      dispatchSpy.mock.calls.some(([event]) => event.type === DASHBOARD_ENTITY_CREATED_EVENT),
    ).toBe(true);

    dispatchSpy.mockRestore();
  });

  describe('case management spine', () => {
    it('routes list_people, enroll_person, record_service and people_served through manage-programs', async () => {
      managePrograms.mockResolvedValue({ data: {}, error: null });

      await programsApi.listPeople('np-1', { search: 'ana', programId: 'prog-1' });
      expect(managePrograms).toHaveBeenLastCalledWith({
        programAction: 'list_people',
        nonprofitId: 'np-1',
        search: 'ana',
        programId: 'prog-1',
      });

      await programsApi.enrollPerson('np-1', {
        personId: 'per-1',
        programId: 'prog-2',
        referredFromEnrollmentId: 'enr-1',
      });
      expect(managePrograms).toHaveBeenLastCalledWith({
        programAction: 'enroll_person',
        nonprofitId: 'np-1',
        programId: 'prog-2',
        data: { personId: 'per-1', programId: 'prog-2', referredFromEnrollmentId: 'enr-1' },
      });

      await programsApi.recordService('np-1', {
        enrollmentId: 'enr-1',
        serviceId: 'shelter_night',
        quantity: 2,
      });
      expect(managePrograms).toHaveBeenLastCalledWith({
        programAction: 'record_service',
        nonprofitId: 'np-1',
        data: { enrollmentId: 'enr-1', serviceId: 'shelter_night', quantity: 2 },
      });

      await programsApi.peopleServed('np-1');
      expect(managePrograms).toHaveBeenLastCalledWith({
        programAction: 'people_served',
        nonprofitId: 'np-1',
      });
    });

    it('returns the count envelope the door produces, untouched', async () => {
      managePrograms.mockResolvedValue({
        data: { active_people: 1, enrollments: 3, service_events: 2 },
        error: null,
      });
      const result = await programsApi.peopleServed('np-1', { programId: 'prog-1' });
      expect(result.data).toEqual({ active_people: 1, enrollments: 3, service_events: 2 });
    });
  });

  describe('peopleActiveNow', () => {
    const rpc = api.rpc;
    const fails = (code: string) => ({ data: null, error: { code, message: 'from the database' } });
    const total = (n: unknown) => ({ program_id: null, active_people: n });
    const program = (id: unknown, n: unknown) => ({ program_id: id, active_people: n });

    it('reads the total and each program from public.people_active_now_count in one call', async () => {
      rpc.mockResolvedValue({
        data: [total(3), program('prog-1', 2), program('prog-2', 2)],
        error: null,
      });
      const result = await programsApi.peopleActiveNow('np-1');
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledWith('people_active_now_count', { p_nonprofit_id: 'np-1' });
      expect(managePrograms).not.toHaveBeenCalled();
      expect(result).toEqual({
        data: { total: 3, byProgram: { 'prog-1': 2, 'prog-2': 2 } },
        error: null,
      });
    });

    it('scopes volunteer/intern counts to assignedProgramIds and skips RPC when empty', async () => {
      expect(
        await programsApi.peopleActiveNow('np-1', { role: 'volunteer', assignedProgramIds: [] }),
      ).toEqual({ data: { total: 0, byProgram: {} }, error: null });
      expect(rpc).not.toHaveBeenCalled();

      expect((await programsApi.peopleActiveNow('np-1', { role: 'donor' })).error?.code).toBe(
        'forbidden',
      );
      expect(rpc).not.toHaveBeenCalled();

      rpc.mockResolvedValue({
        data: [total(5), program('prog-1', 2), program('prog-2', 4)],
        error: null,
      });
      const scoped = await programsApi.peopleActiveNow('np-1', {
        role: 'intern',
        assignedProgramIds: ['prog-1'],
      });
      expect(scoped).toEqual({
        data: { total: 2, byProgram: { 'prog-1': 2 } },
        error: null,
      });
    });

    it('reads an organization with nobody active as a total of zero', async () => {
      rpc.mockResolvedValue({ data: [total(0)], error: null });
      const result = await programsApi.peopleActiveNow('np-1');
      expect(result.data).toEqual({ total: 0, byProgram: {} });
    });

    it('says not available, never zero, while the migration is unapplied', async () => {
      for (const code of ['PGRST202', '42883']) {
        rpc.mockResolvedValue(fails(code));
        const result = await programsApi.peopleActiveNow('np-1');
        expect(result.data).toBeNull();
        expect(result.error?.code).toBe('not_available');
        expect(result.error?.message).toBe('People enrolled right now is not available yet.');
      }
    });

    it('tells a non-member apart from any other failure', async () => {
      rpc.mockResolvedValue(fails('42501'));
      expect((await programsApi.peopleActiveNow('np-1')).error?.code).toBe('forbidden');
      rpc.mockResolvedValue(fails('57014'));
      expect((await programsApi.peopleActiveNow('np-1')).error?.code).toBe('database');
    });

    it.each([
      ['no total row', [program('prog-1', 1)]],
      ['two total rows', [total(1), total(1)]],
      ['a count as text', [total('3')]],
      ['a negative count', [total(-1)]],
      ['a program with no id', [total(1), program('', 1)]],
      ['the same program twice', [total(2), program('prog-1', 1), program('prog-1', 1)]],
      ['not a list', total(1)],
    ])('refuses %s instead of showing a wrong number', async (_label, data) => {
      rpc.mockResolvedValue({ data, error: null });
      const result = await programsApi.peopleActiveNow('np-1');
      expect(result).toEqual({
        data: null,
        error: {
          code: 'unexpected_shape',
          message: 'People enrolled came back in an unexpected shape.',
        },
      });
    });

    it('asks for a nonprofit before reading anything', async () => {
      const result = await programsApi.peopleActiveNow('  ');
      expect(result.error?.code).toBe('invalid_input');
      expect(rpc).not.toHaveBeenCalled();
    });
  });
});
