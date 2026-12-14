import { describe, expect, it } from 'vitest';

import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';

import {
  DEFAULT_STAGED_RECORDS_CONFIG,
  daysInCurrentStage,
  describeAge,
  groupByStage,
  moveStagedRecord,
  newStagedRecordData,
  parseStagedRecordData,
  resolveStagedRecordsConfig,
  STAGED_RECORDS_MAX_LOG,
} from './stagedRecordsModel';

const NOW = new Date('2026-10-06T12:00:00.000Z');

function moduleWith(config: Record<string, unknown>): ProgramSurfaceModuleV1 {
  return {
    id: 'm1',
    type: 'staged_records',
    title: 'Cases',
    layout: 'full',
    config,
    visibility: 'staff',
  };
}

const CASES = resolveStagedRecordsConfig(
  moduleWith({
    stages: [
      { id: 'intake', label: 'Intake' },
      { id: 'safety_plan', label: 'Safety plan' },
      { id: 'active', label: 'Active' },
      { id: 'closed', label: 'Closed', terminal: true },
    ],
    rowNoun: 'Case',
    ownerLabel: 'Advocate',
  }),
);

describe('resolveStagedRecordsConfig', () => {
  it('reads stages, the row noun and the owner label from config', () => {
    expect(CASES.stages.map((s) => s.id)).toEqual(['intake', 'safety_plan', 'active', 'closed']);
    expect(CASES.stages[3]?.terminal).toBe(true);
    expect(CASES.rowNoun).toBe('Case');
    expect(CASES.ownerLabel).toBe('Advocate');
  });

  it('falls back to the default stages when none parse, and drops bad entries', () => {
    const none = resolveStagedRecordsConfig(
      moduleWith({ stages: [{ id: 'No Spaces', label: 'x' }, 7] }),
    );
    expect(none.stages).toEqual(DEFAULT_STAGED_RECORDS_CONFIG.stages);
    const some = resolveStagedRecordsConfig(
      moduleWith({
        stages: [{ id: 'a', label: 'A' }, { id: 'a', label: 'Again' }, { label: 'no id' }],
      }),
    );
    expect(some.stages).toEqual([{ id: 'a', label: 'A' }]);
  });
});

describe('parseStagedRecordData', () => {
  it('keeps a known stage and a well-formed log', () => {
    const data = parseStagedRecordData(
      {
        title: 'Case 0412',
        owner: 'AS',
        stage: 'active',
        stage_log: [
          { stage: 'intake', at: '2026-08-22T00:00:00.000Z', by: 'u1' },
          { stage: 'active', at: '2026-09-04T00:00:00.000Z', by: 'u1' },
          { stage: 'bad', at: 'not a date' },
        ],
      },
      CASES,
    );
    expect(data.stage).toBe('active');
    expect(data.stage_log).toHaveLength(2);
  });

  it('lands an unknown stage in the first stage rather than hiding the row', () => {
    const data = parseStagedRecordData({ title: 'x', stage: 'renamed_away' }, CASES);
    expect(data.stage).toBe('intake');
    expect(data.stage_log).toEqual([]);
  });
});

describe('moves', () => {
  it('a new row starts in the first stage with one stamped log entry', () => {
    const data = newStagedRecordData({ title: ' Case 0431 ', owner: 'RK' }, CASES, 'u1', NOW);
    expect(data).toEqual({
      title: 'Case 0431',
      owner: 'RK',
      stage: 'intake',
      stage_log: [{ stage: 'intake', at: NOW.toISOString(), by: 'u1' }],
    });
  });

  it('a move appends a stamped entry; an unknown or same stage writes nothing', () => {
    const start = newStagedRecordData({ title: 'c', owner: '' }, CASES, 'u1', NOW);
    const later = new Date('2026-10-16T12:00:00.000Z');
    const moved = moveStagedRecord(start, 'safety_plan', CASES, 'u2', later);
    expect(moved?.stage).toBe('safety_plan');
    expect(moved?.stage_log.at(-1)).toEqual({
      stage: 'safety_plan',
      at: later.toISOString(),
      by: 'u2',
    });
    expect(moveStagedRecord(start, 'nope', CASES, 'u2', later)).toBeNull();
    expect(moveStagedRecord(start, 'intake', CASES, 'u2', later)).toBeNull();
  });

  it('caps the log so a row bounced forever stays small', () => {
    let data = newStagedRecordData({ title: 'c', owner: '' }, CASES, null, NOW);
    for (let i = 0; i < STAGED_RECORDS_MAX_LOG + 10; i += 1) {
      data =
        moveStagedRecord(data, data.stage === 'intake' ? 'active' : 'intake', CASES, null, NOW) ??
        data;
    }
    expect(data.stage_log).toHaveLength(STAGED_RECORDS_MAX_LOG);
  });
});

describe('age and grouping', () => {
  it('counts whole days since the latest entry into the current stage', () => {
    const data = parseStagedRecordData(
      {
        stage: 'active',
        stage_log: [
          { stage: 'intake', at: '2026-09-01T00:00:00.000Z' },
          { stage: 'active', at: '2026-10-03T06:00:00.000Z' },
        ],
      },
      CASES,
    );
    expect(daysInCurrentStage(data, NOW)).toBe(3);
    expect([describeAge(3), describeAge(1), describeAge(0), describeAge(null)]).toEqual([
      '3 days',
      '1 day',
      'today',
      '',
    ]);
    expect(daysInCurrentStage(parseStagedRecordData({}, CASES), NOW)).toBeNull();
  });

  it('groups rows into every configured stage, empty columns included', () => {
    const rows = [
      { id: '1', data: parseStagedRecordData({ stage: 'active' }, CASES) },
      { id: '2', data: parseStagedRecordData({ stage: 'intake' }, CASES) },
    ];
    const grouped = groupByStage(rows, CASES);
    expect(grouped.map((g) => g.rows.length)).toEqual([1, 0, 1, 0]);
  });
});
