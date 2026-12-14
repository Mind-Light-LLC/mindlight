import { describe, expect, it } from 'vitest';
import type { LoopHeartbeatRow } from '@api';
import { buildLoopHealth, formatAge, formatSeconds, stepResult } from './philLoopHealth';

const now = new Date('2026-12-02T03:00:00Z');
let id = 0;
const row = (
  probe: string,
  status: string,
  createdAt: string,
  detail: Record<string, unknown> = {},
  latencyMs: number | null = null,
): LoopHeartbeatRow => ({ id: (id += 1), probe, status, latencyMs, detail, createdAt });

describe('stepResult', () => {
  it('reads P2 loop_status and P3 verdict, with not built stored as idle', () => {
    expect(stepResult('pass', { loop_status: 'pass' })).toBe('pass');
    expect(stepResult('idle', { loop_status: 'not_built', state: 'not_built' })).toBe('not_built');
    expect(stepResult('idle', { verdict: 'not_built' })).toBe('not_built');
    expect(stepResult('fail', { verdict: 'fail' })).toBe('fail');
  });

  it('never reads greener than the stored status', () => {
    expect(stepResult('idle', { verdict: 'pass' })).toBe('unknown');
    expect(stepResult('idle', {})).toBe('unknown');
    expect(stepResult('fail', { loop_status: 'pass' })).toBe('fail');
    expect(stepResult('pass', { verdict: 'fail' })).toBe('fail');
    expect(stepResult('pass', { loop_status: 'not_built' })).toBe('not_built');
    expect(stepResult('weird', { loop_status: 'pass' })).toBe('unknown');
  });
});

describe('buildLoopHealth', () => {
  it('is empty with no rows', () => {
    expect(buildLoopHealth([], now)).toEqual({ kind: 'empty' });
  });

  it('keeps the newest row per step, groups by door and orders by the loop', () => {
    const view = buildLoopHealth(
      [
        row('loop:memory', 'pass', '2026-12-02T02:44:00Z'),
        row('loop:memory', 'fail', '2026-12-02T01:44:00Z'),
        row('loop:monitor_and_guardrails', 'pass', '2026-12-02T02:44:00Z'),
        row('loop:zz_new_step', 'pass', '2026-12-02T02:44:00Z'),
        row('loop:send_outbox', 'idle', '2026-12-02T02:44:00Z', {
          loop_status: 'not_built',
          not_built_reason: 'No outbox sender yet',
        }),
        row('loop-ui:ask_question', 'fail', '2026-12-02T02:50:00.000+00:00', {
          verdict: 'fail',
          problems: ['typing bubble not within 1 s'],
          typingMs: 1400,
          firstTextMs: 3400,
          fullMs: 12_000,
        }),
      ],
      now,
    );
    if (view.kind !== 'runs') throw new Error('expected runs');
    expect(view.groups.map((g) => g.title)).toEqual(['Platform check', 'Browser journey']);
    expect(view.groups[0].steps.map((s) => [s.label, s.result])).toEqual([
      ['Inbox watch and guardrails', 'pass'],
      ['Outbox sends', 'not_built'],
      ['Memory saved', 'pass'],
      ['Zz new step', 'pass'],
    ]);
    expect(view.groups[0].steps[1].reason).toBe('No outbox sender yet');
    expect(view.groups[1].steps[0].reason).toBe('typing bubble not within 1 s');
    expect(view.counts).toEqual({ pass: 3, fail: 1, not_built: 1, unknown: 0 });
    expect(view.lastRunAt).toBe('2026-12-02T02:50:00.000+00:00');
    expect(view.stale).toBe(false);
    expect(view.speed).toEqual({
      typingMs: 1400,
      firstTextMs: 3400,
      fullMs: 12_000,
      at: '2026-12-02T02:50:00.000+00:00',
    });
  });

  it('marks a run over two hours old stale, and each old step too', () => {
    const view = buildLoopHealth(
      [
        row('loop:memory', 'pass', '2026-12-02T00:30:00Z'),
        row('loop:cleanup', 'fail', '2026-12-02T00:59:00Z', { blocked_by: 'governed_staging' }),
      ],
      now,
    );
    if (view.kind !== 'runs') throw new Error('expected runs');
    expect(view.stale).toBe(true);
    expect(view.groups[0].stale).toBe(true);
    expect(view.groups[0].steps.every((s) => s.stale)).toBe(true);
    expect(view.groups[0].steps[1].reason).toBe('Blocked by Governed staging');
    expect(view.speed).toBeNull();
  });
});

describe('formatting', () => {
  it('shows seconds with one decimal, or null when not measured', () => {
    expect(formatSeconds(3400)).toBe('3.4 s');
    expect(formatSeconds(null)).toBeNull();
    expect(formatSeconds(-1)).toBeNull();
  });

  it('shows a plain age', () => {
    expect(formatAge('2026-12-02T02:59:30Z', now)).toBe('just now');
    expect(formatAge('2026-12-02T02:48:00Z', now)).toBe('12 min ago');
    expect(formatAge('2026-12-01T23:00:00Z', now)).toBe('4 h ago');
    expect(formatAge('2026-11-29T03:00:00Z', now)).toBe('3 days ago');
    expect(formatAge('not a time', now)).toBe('time not recorded');
  });
});
