import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({ query: vi.fn(), supabase: null as unknown }));
vi.mock('@api/client', () => ({
  default: {
    query: apiMocks.query,
    get supabase() {
      return apiMocks.supabase;
    },
  },
}));

import { orgAssertionsApi } from './orgAssertions';

type Step = { op: string; res: { data: unknown; error: { message: string } | null } };
const mkClient = (steps: Step[]) => {
  const calls: Array<{ op: string; payload?: unknown }> = [];
  const next = (op: string, payload?: unknown) => {
    const s = steps.shift();
    if (!s || s.op !== op) throw new Error(`Expected ${s?.op}, got ${op}`);
    calls.push({ op, payload });
    return s.res;
  };
  const ch = (op: string, payload?: unknown): Record<string, unknown> => ({
    eq: () => ch(op, payload),
    in: () => ch(op, payload),
    is: () => ch(op, payload),
    limit: () => ch(op, payload),
    select: () => ch(op, payload),
    then: (r: (v: unknown) => unknown, e?: (x: unknown) => unknown) =>
      Promise.resolve(next(op, payload)).then(r, e),
  });
  return {
    calls,
    from: vi.fn((t: string) => {
      expect(t).toBe('org_assertions');
      return {
        select: () => ch('select'),
        update: (p: unknown) => ch('update', p),
        insert: (p: unknown) => ({ select: () => ({ single: async () => next('insert', p) }) }),
      };
    }),
  };
};

describe('orgAssertionsApi', () => {
  beforeEach(() => {
    apiMocks.query.mockReset();
    apiMocks.supabase = null;
  });

  it('queries only live columns on org_assertions without base_field_key or qualifier_key', async () => {
    const order = vi
      .fn()
      .mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [], error: null }) });
    const inFn = vi.fn().mockReturnValue({ is: vi.fn().mockReturnValue({ order }) });
    const select = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ in: inFn }) });
    apiMocks.query.mockImplementation((_t: string, cb: (q: unknown) => unknown) => cb({ select }));
    await orgAssertionsApi.listOrgRecordFacts('np-1');
    expect(select.mock.calls[0][0]).not.toMatch(/base_field_key|qualifier_key/);
    expect(inFn).toHaveBeenCalledWith('entity_domain', ['identity', 'governance', 'financials']);
  });

  it('recordFact closes open winner BEFORE inserting, links superseded_by, and rolls back on insert failure', async () => {
    const inserted = { id: 'new-1', field_key: 'governance.chief_executive', value_scalar: 'Bob' };
    const ok = mkClient([
      { op: 'select', res: { data: [{ id: 'old-1' }], error: null } },
      { op: 'update', res: { data: null, error: null } },
      { op: 'insert', res: { data: inserted, error: null } },
      { op: 'update', res: { data: null, error: null } },
    ]);
    apiMocks.supabase = ok;
    const r = await orgAssertionsApi.recordFact({
      nonprofitId: 'np-1',
      entityDomain: 'governance',
      fieldKey: 'governance.chief_executive',
      valueScalar: 'Bob',
      validFrom: '2025-05-01',
    });
    expect(r.data).toEqual(inserted);
    expect(ok.calls.map((c) => c.op)).toEqual(['select', 'update', 'insert', 'update']);
    expect(ok.calls[1].payload).toEqual({
      valid_to: '2025-05-01T00:00:00.000Z',
      supersession_reason: 'human_correction',
    });
    expect(ok.calls[2].payload).not.toHaveProperty('base_field_key');
    expect(ok.calls[3].payload).toEqual({ superseded_by: 'new-1' });

    const fail = mkClient([
      { op: 'select', res: { data: [{ id: 'old-1' }], error: null } },
      { op: 'update', res: { data: null, error: null } },
      { op: 'insert', res: { data: null, error: { message: 'boom' } } },
      { op: 'update', res: { data: null, error: null } },
    ]);
    apiMocks.supabase = fail;
    const er = await orgAssertionsApi.recordFact({
      nonprofitId: 'np-1',
      entityDomain: 'identity',
      fieldKey: 'identity.legal_form',
      valueScalar: 'US-CA:public_benefit_corp',
    });
    expect(er.error?.message).toBe('boom');
    expect(fail.calls[3].payload).toEqual({ valid_to: null, supersession_reason: null });
  });

  it('closeFact closes open rows and handles empty open sets', async () => {
    const client = mkClient([
      { op: 'select', res: { data: [], error: null } },
      { op: 'select', res: { data: [{ id: 'o1' }], error: null } },
      { op: 'update', res: { data: [{ id: 'o1' }], error: null } },
    ]);
    apiMocks.supabase = client;
    expect(
      await orgAssertionsApi.closeFact({
        nonprofitId: 'np-1',
        entityDomain: 'identity',
        fieldKey: 'identity.tax_status@US-CA',
      }),
    ).toEqual({ data: [], error: null });
    expect(
      (
        await orgAssertionsApi.closeFact({
          nonprofitId: 'np-1',
          entityDomain: 'identity',
          fieldKey: 'identity.tax_status@US-CA',
          validTo: '2026-01-02',
        })
      ).data,
    ).toEqual([{ id: 'o1' }]);
    expect(client.calls.map((c) => c.op)).toEqual(['select', 'select', 'update']);
    expect(client.calls[2].payload).toEqual({
      valid_to: '2026-01-02T00:00:00.000Z',
      supersession_reason: 'human_correction',
    });
  });
});
