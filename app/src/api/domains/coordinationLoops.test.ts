import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: {
    query: queryMock,
    rpc: rpcMock,
  },
}));

import {
  coordinationLoopsApi,
  type CoordinationLoopKind,
  type CoordinationLoopRow,
  type CoordinationReceipt,
} from './coordinationLoops';

interface RecordedQueryBuilder {
  calls: Array<{ method: string; args: unknown[] }>;
  select: (cols: string) => RecordedQueryBuilder;
  eq: (col: string, val: unknown) => RecordedQueryBuilder;
  is: (col: string, val: unknown) => RecordedQueryBuilder;
  order: (col: string, opts: { ascending: boolean }) => RecordedQueryBuilder;
  limit: (n: number) => RecordedQueryBuilder;
  maybeSingle: () => RecordedQueryBuilder;
}

function createBuilder(): RecordedQueryBuilder {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const builder: RecordedQueryBuilder = {
    calls,
    select: (...args) => {
      calls.push({ method: 'select', args });
      return builder;
    },
    eq: (...args) => {
      calls.push({ method: 'eq', args });
      return builder;
    },
    is: (...args) => {
      calls.push({ method: 'is', args });
      return builder;
    },
    order: (...args) => {
      calls.push({ method: 'order', args });
      return builder;
    },
    limit: (...args) => {
      calls.push({ method: 'limit', args });
      return builder;
    },
    maybeSingle: (...args) => {
      calls.push({ method: 'maybeSingle', args });
      return builder;
    },
  };
  return builder;
}

const ALL_LOOP_KINDS: readonly CoordinationLoopKind[] = [
  'volunteer_enquiry',
  'donor_csv_loaded',
  'grant_award_recorded',
  'grant_application_submitted',
  'phil_obligation_cited',
  'org_record_exported',
];

function buildLoopRow(kind: CoordinationLoopKind, idx: number): CoordinationLoopRow {
  return {
    id: `00000000-0000-4000-8000-00000000000${idx}`,
    nonprofit_id: 'ca-nonprofit-1',
    kind,
    proposal_table: `table_${kind}`,
    proposal_id: `prop-${idx}`,
    status: 'completed',
    outcome: 'confirmed',
    bypassed: false,
    platform_staff_acted: false,
    opened_clock: idx * 2 - 1,
    completed_clock: idx * 2,
    opened_at: '2026-11-30T18:00:00.000Z',
    completed_at: '2026-11-30T18:01:00.000Z',
  };
}

describe('coordinationLoopsApi', () => {
  beforeEach(() => {
    queryMock.mockReset();
    rpcMock.mockReset();
  });

  it('lists all six coordination loop kinds (volunteer_enquiry + five bar kinds) newest first', async () => {
    const builder = createBuilder();
    const seededRows = ALL_LOOP_KINDS.map((kind, i) => buildLoopRow(kind, i + 1));

    queryMock.mockImplementationOnce(
      async (table: string, build: (q: RecordedQueryBuilder) => unknown) => {
        expect(table).toBe('coordination_loops');
        build(builder);
        return { data: seededRows, error: null };
      },
    );

    const res = await coordinationLoopsApi.list('ca-nonprofit-1', 50);
    expect(res.error).toBeNull();
    expect(res.data?.map((r) => r.kind)).toEqual(ALL_LOOP_KINDS);
    expect(builder.calls).toEqual([
      {
        method: 'select',
        args: [
          'id, nonprofit_id, kind, proposal_table, proposal_id, status, outcome, bypassed, platform_staff_acted, opened_clock, completed_clock, opened_at, completed_at',
        ],
      },
      { method: 'eq', args: ['nonprofit_id', 'ca-nonprofit-1'] },
      { method: 'is', args: ['deleted_at', null] },
      { method: 'order', args: ['opened_at', { ascending: false }] },
      { method: 'limit', args: [50] },
    ]);
  });

  it('fetches one coordination loop by proposal_id via forProposal', async () => {
    const builder = createBuilder();
    const row = buildLoopRow('grant_application_submitted', 3);

    queryMock.mockImplementationOnce(
      async (table: string, build: (q: RecordedQueryBuilder) => unknown) => {
        expect(table).toBe('coordination_loops');
        build(builder);
        return { data: row, error: null };
      },
    );

    const res = await coordinationLoopsApi.forProposal('ca-nonprofit-1', 'prop-3');
    expect(res.error).toBeNull();
    expect(res.data?.kind).toBe('grant_application_submitted');
    expect(res.data?.bypassed).toBe(false);
    expect(builder.calls).toContainEqual({ method: 'eq', args: ['proposal_id', 'prop-3'] });
    expect(builder.calls).toContainEqual({ method: 'maybeSingle', args: [] });
  });

  it('calls coordination_loop_receipt RPC and types bar-step completeness', async () => {
    const sampleReceipt: CoordinationReceipt = {
      receipt_version: 1,
      generated_at: '2026-11-30T18:05:00.000Z',
      loop: {
        id: '00000000-0000-4000-8000-000000000005',
        kind: 'phil_obligation_cited',
        status: 'completed',
        outcome: 'confirmed',
        bypassed: false,
        platform_staff_acted: false,
        opened_at: '2026-11-30T18:00:00.000Z',
        opened_clock: 9,
        completed_at: '2026-11-30T18:01:00.000Z',
        completed_clock: 10,
      },
      organization: { id: 'ca-nonprofit-1', name: 'Oakland Youth Arts', ein: '94-7654321' },
      principal: { proposer: null, decided_by: null, approved_by: null },
      evidence: [
        {
          seq: 1,
          step: 'claimed',
          object: { table: 'nonprofit_admins', id: 'admin-1' },
          principal_kind: 'org_member',
          actor_id: '00000000-0000-4000-8000-000000000099',
          actor_is_platform_staff: false,
          request_role: null,
          door: null,
          trail_event_id: '00000000-0000-4000-8000-0000000000e1',
          clock: 9,
          recorded_at: '2026-11-30T18:00:00.000Z',
          detail: { resolved_at_open: true },
        },
        {
          seq: 6,
          step: 'recorded',
          object: { table: 'phil_turns', id: 'turn-1' },
          principal_kind: 'org_member',
          actor_id: '00000000-0000-4000-8000-000000000099',
          actor_is_platform_staff: false,
          request_role: 'service_role',
          door: 'phil',
          trail_event_id: '00000000-0000-4000-8000-0000000000e2',
          clock: 10,
          recorded_at: '2026-11-30T18:01:00.000Z',
          detail: { citation_count: 1 },
        },
      ],
      action: null,
      outcome: { status: 'confirmed', updated_at: '2026-11-30T18:01:00.000Z' },
      completeness: {
        steps_present: ['claimed', 'recorded'],
        steps_missing: [],
        complete: true,
        counts_toward_gate: true,
      },
    };

    rpcMock.mockResolvedValueOnce({ data: sampleReceipt, error: null });

    const res = await coordinationLoopsApi.receipt('00000000-0000-4000-8000-000000000005');
    expect(rpcMock).toHaveBeenCalledWith('coordination_loop_receipt', {
      p_loop_id: '00000000-0000-4000-8000-000000000005',
    });
    expect(res.data?.loop.kind).toBe('phil_obligation_cited');
    expect(res.data?.completeness.counts_toward_gate).toBe(true);
  });
});
