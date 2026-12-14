import { beforeEach, describe, expect, it, vi } from 'vitest';

type TableResponse = {
  data: Record<string, unknown>[];
  error: { message: string } | null;
  count: number | null;
};

type RecordedCall = {
  table: string;
  columns: string;
  selectOptions: unknown;
  orderColumn: string;
  orderOptions: unknown;
  limit: number;
};

const tableState = vi.hoisted(() => ({
  responses: new Map<string, TableResponse>(),
  calls: [] as RecordedCall[],
}));

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => ({
        select: (columns: string, selectOptions?: unknown) => ({
          order: (orderColumn: string, orderOptions?: unknown) => ({
            limit: (limit: number) => {
              tableState.calls.push({
                table,
                columns,
                selectOptions,
                orderColumn,
                orderOptions,
                limit,
              });
              const res = tableState.responses.get(table) ?? {
                data: [],
                error: null,
                count: 0,
              };
              return Promise.resolve({
                data: res.data.slice(0, limit),
                error: res.error,
                count: res.count,
              });
            },
          }),
        }),
      }),
    },
  },
}));

import { continualLoopMetricsApi } from './continualLoopMetrics';

const setTable = (
  table: string,
  data: Record<string, unknown>[],
  count: number | null = data.length,
  error: { message: string } | null = null,
) => {
  tableState.responses.set(table, { data, error, count });
};

describe('continualLoopMetricsApi.fetch', () => {
  beforeEach(() => {
    tableState.responses.clear();
    tableState.calls = [];
  });

  it('returns null when every continual-loop table is empty', async () => {
    const result = await continualLoopMetricsApi.fetch();
    expect(result).toBeNull();
    expect(tableState.calls).toHaveLength(4);
    for (const call of tableState.calls) {
      expect(call.selectOptions).toEqual({ count: 'exact' });
      expect(call.limit).toBe(2001);
    }
  });

  it('aggregates untruncated tables with truncated: false and clean series points', async () => {
    setTable('phil_action_outcomes', [
      { verification_level: 'L3', recorded_at: '2026-05-30T10:00:00Z' },
      { verification_level: 'L0', recorded_at: '2026-05-29T10:00:00Z' },
    ]);
    setTable('phil_prediction_feedback', [
      { learning_weight: 0.8, divergence: { magnitude: -2.5 }, created_at: '2026-05-30T12:00:00Z' },
      { learning_weight: 0.2, divergence: { magnitude: 1.5 }, created_at: '2026-05-29T12:00:00Z' },
    ]);
    setTable('phil_online_grades', [
      { overall: 0.9, passed: true, created_at: '2026-05-30T14:00:00Z' },
      { overall: 0.5, passed: false, created_at: '2026-05-29T14:00:00Z' },
    ]);
    setTable('phil_preferences', [
      { created_at: '2026-05-30T09:00:00Z' },
      { created_at: '2026-05-29T09:00:00Z' },
    ]);

    const snapshot = await continualLoopMetricsApi.fetch(10);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.truncated).toBe(false);
    expect(snapshot?.windowLimit).toBe(10);
    expect(snapshot?.outcomeCaptureRate).toEqual({
      withFeedback: 2,
      total: 2,
      rate: 1,
      truncated: false,
    });
    expect(snapshot?.weightedSampleProxy).toEqual({
      totalWeight: 1,
      series: [
        { bucket: '2026-05-29', value: 0.2 },
        { bucket: '2026-05-30', value: 1 },
      ],
      truncated: false,
      sampledRows: 2,
      totalRows: 2,
    });
    expect(snapshot?.predictionDrift.meanMagnitude).toBe(2);
    expect(snapshot?.evalScoreTrend).toEqual({
      meanOverall: 0.7,
      passRate: 0.5,
      series: [
        { bucket: '2026-05-29', value: 0.5 },
        { bucket: '2026-05-30', value: 0.9 },
      ],
      truncated: false,
      sampledRows: 2,
    });
    expect(snapshot?.preferenceGrowth).toEqual({
      total: 2,
      series: [
        { bucket: '2026-05-29', value: 1 },
        { bucket: '2026-05-30', value: 2 },
      ],
      truncated: false,
      sampledRows: 2,
      totalRows: 2,
    });
    expect(snapshot?.verificationLevels).toEqual({
      counts: { L0: 1, L1: 0, L2: 0, L3: 1, L4: 0 },
      total: 2,
      lowQualityShare: 0.5,
      truncated: false,
      sampledRows: 2,
    });
  });

  it('uses exact counts when rows exceed the limit, slices the probe row, and marks truncated: true', async () => {
    setTable(
      'phil_preferences',
      [
        { created_at: '2026-05-30T10:00:00Z' },
        { created_at: '2026-05-29T10:00:00Z' },
        { created_at: '2026-05-28T10:00:00Z' },
      ],
      3400,
    );
    setTable(
      'phil_prediction_feedback',
      [
        { learning_weight: 1.5, divergence: { magnitude: 2 }, created_at: '2026-05-30T10:00:00Z' },
        { learning_weight: 2.5, divergence: { magnitude: 4 }, created_at: '2026-05-29T10:00:00Z' },
        { learning_weight: 99, divergence: { magnitude: 99 }, created_at: '2026-05-28T10:00:00Z' },
      ],
      2800,
    );
    setTable(
      'phil_action_outcomes',
      [
        { verification_level: 'L4', recorded_at: '2026-05-30T10:00:00Z' },
        { verification_level: 'L2', recorded_at: '2026-05-29T10:00:00Z' },
        { verification_level: 'L0', recorded_at: '2026-05-28T10:00:00Z' },
      ],
      5600,
    );

    const snapshot = await continualLoopMetricsApi.fetch(2);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.truncated).toBe(true);
    expect(snapshot?.windowLimit).toBe(2);

    // Exact count prevents silent freeze at the 2-row window cap.
    expect(snapshot?.preferenceGrowth.total).toBe(3400);
    expect(snapshot?.preferenceGrowth.truncated).toBe(true);
    expect(snapshot?.preferenceGrowth.sampledRows).toBe(2);
    expect(snapshot?.preferenceGrowth.totalRows).toBe(3400);
    expect(snapshot?.preferenceGrowth.series).toEqual([
      { bucket: '2026-05-29', value: 1, truncated: true, windowLimit: 2, totalRows: 3400 },
      { bucket: '2026-05-30', value: 2, truncated: true, windowLimit: 2, totalRows: 3400 },
    ]);

    // Probe row (learning_weight: 99) is sliced off before summing.
    expect(snapshot?.weightedSampleProxy.totalWeight).toBe(4);
    expect(snapshot?.weightedSampleProxy.truncated).toBe(true);
    expect(snapshot?.weightedSampleProxy.sampledRows).toBe(2);
    expect(snapshot?.weightedSampleProxy.totalRows).toBe(2800);

    // Exact counts back capture rate and total outcomes, while L0..L4 counts cover the 2-row sample.
    expect(snapshot?.outcomeCaptureRate).toEqual({
      withFeedback: 2800,
      total: 5600,
      rate: 0.5,
      truncated: false,
    });
    expect(snapshot?.verificationLevels).toEqual({
      counts: { L0: 0, L1: 0, L2: 1, L3: 0, L4: 1 },
      total: 5600,
      lowQualityShare: 0,
      truncated: true,
      sampledRows: 2,
    });
  });

  it('detects truncation via the limit + 1 probe row even when count is null', async () => {
    setTable(
      'phil_preferences',
      [
        { created_at: '2026-05-30T10:00:00Z' },
        { created_at: '2026-05-29T10:00:00Z' },
        { created_at: '2026-05-28T10:00:00Z' },
      ],
      null,
    );

    const snapshot = await continualLoopMetricsApi.fetch(2);
    expect(snapshot?.truncated).toBe(true);
    expect(snapshot?.preferenceGrowth.truncated).toBe(true);
    expect(snapshot?.preferenceGrowth.total).toBe(2);
    expect(snapshot?.preferenceGrowth.sampledRows).toBe(2);
    expect(snapshot?.preferenceGrowth.series).toEqual([
      { bucket: '2026-05-29', value: 1, truncated: true, windowLimit: 2 },
      { bucket: '2026-05-30', value: 2, truncated: true, windowLimit: 2 },
    ]);
  });

  it('throws a labeled error when a table read fails', async () => {
    setTable('phil_online_grades', [], null, { message: 'statement timeout' });
    await expect(continualLoopMetricsApi.fetch()).rejects.toThrow(
      'continual loop metrics: phil_online_grades read failed: statement timeout',
    );
  });
});
