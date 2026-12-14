/**
 * `loopHeartbeatApi.listRecent`: the query it builds and how it narrows rows.
 * Who may read is decided by RLS policy prod_truth_heartbeat_platform_admin_read_loop
 * (migration 20261202141410), proven by supabase/tests/prodTruthHeartbeatAdminRead.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  like: vi.fn(),
  order: vi.fn(),
  limit: vi.fn(),
}));

vi.mock('@api/client', () => {
  const chain = {
    select: (...args: unknown[]) => (calls.select(...args), chain),
    like: (...args: unknown[]) => (calls.like(...args), chain),
    order: (...args: unknown[]) => (calls.order(...args), chain),
    limit: (...args: unknown[]) => calls.limit(...args),
  };
  return {
    default: {
      supabase: { from: (...args: unknown[]) => (calls.from(...args), chain) },
    },
  };
});

import { LOOP_HEARTBEAT_LIMIT, loopHeartbeatApi, toLoopHeartbeatRow } from './loopHeartbeat';

beforeEach(() => {
  for (const fn of Object.values(calls)) fn.mockReset();
});

describe('loopHeartbeatApi.listRecent', () => {
  it('reads only loop rows, newest first, capped, with an exact total', async () => {
    calls.limit.mockResolvedValue({
      data: [
        {
          id: 7,
          probe: 'loop:memory',
          status: 'pass',
          latency_ms: 420,
          detail: { loop_status: 'pass' },
          created_at: '2026-12-02T01:44:00Z',
        },
      ],
      error: null,
      count: 23,
    });
    const out = await loopHeartbeatApi.listRecent();
    expect(calls.from).toHaveBeenCalledWith('prod_truth_heartbeat');
    expect(calls.select).toHaveBeenCalledWith('id, probe, status, latency_ms, detail, created_at', {
      count: 'exact',
    });
    expect(calls.like).toHaveBeenCalledWith('probe', 'loop%');
    expect(calls.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(calls.limit).toHaveBeenCalledWith(LOOP_HEARTBEAT_LIMIT);
    expect(out).toEqual({
      rows: [
        {
          id: 7,
          probe: 'loop:memory',
          status: 'pass',
          latencyMs: 420,
          detail: { loop_status: 'pass' },
          createdAt: '2026-12-02T01:44:00Z',
        },
      ],
      total: 23,
    });
  });

  it('throws on a failed read instead of returning an empty list', async () => {
    calls.limit.mockResolvedValue({ data: null, error: { message: 'boom' }, count: null });
    await expect(loopHeartbeatApi.listRecent()).rejects.toThrow('boom');
  });

  it('reports an unknown total as null', async () => {
    calls.limit.mockResolvedValue({ data: [], error: null, count: null });
    await expect(loopHeartbeatApi.listRecent(5)).resolves.toEqual({ rows: [], total: null });
    expect(calls.limit).toHaveBeenCalledWith(5);
  });
});

describe('toLoopHeartbeatRow', () => {
  it('drops rows missing a probe, status or time and defaults odd fields', () => {
    expect(toLoopHeartbeatRow({ probe: 'loop:x', status: 'pass' })).toBeNull();
    expect(toLoopHeartbeatRow({ status: 'pass', created_at: 't' })).toBeNull();
    expect(
      toLoopHeartbeatRow({
        id: '9',
        probe: 'loop:x',
        status: 'idle',
        latency_ms: 'slow',
        detail: ['not', 'an', 'object'],
        created_at: '2026-12-02T01:44:00Z',
      }),
    ).toEqual({
      id: 9,
      probe: 'loop:x',
      status: 'idle',
      latencyMs: null,
      detail: {},
      createdAt: '2026-12-02T01:44:00Z',
    });
  });
});
