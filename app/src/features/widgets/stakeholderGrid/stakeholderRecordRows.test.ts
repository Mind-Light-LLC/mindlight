import { describe, expect, it } from 'vitest';
import { findStakeholderRoom } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { deriveCardRecordRows, resolveCardEmptyPosture } from './stakeholderRecordRows';
import type { StakeholderStencilPayload } from './stakeholderStencilModels';

describe('stakeholderRecordRows', () => {
  it('resolves empty posture and returns empty rows for unrecorded cards', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    expect(['Not connected', 'Not recorded']).toContain(resolveCardEmptyPosture(card));
    expect(deriveCardRecordRows(card, data, 'East Bay Community Foundation')).toEqual([]);
  });

  it('extracts rows from all 10 stencilPayload kinds and 8 chart variants with period and filterTokens', () => {
    const card = findStakeholderRoom('corporate', 'giving')!.cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    const payloads: StakeholderStencilPayload[] = [
      { kind: 'figure', value: { display: '48' }, line: '48 boxes delivered' },
      {
        kind: 'actions',
        total: 1,
        unit: 'waiting',
        items: [{ id: 'act-1', title: 'Approve batch', status: { label: 'Due', tone: 'warn' } }],
        zeroLine: 'None',
      },
      {
        kind: 'feed',
        entries: [{ id: 'feed-1', title: 'Audit sealed', at: '2026-12-07T10:00:00Z', when: '2h' }],
        span: 'this week',
        zeroLine: 'None',
      },
      {
        kind: 'pipeline',
        stages: [{ id: 'stg-open', label: 'Open', count: 3, amount: '$90K' }],
        line: 'Open calls',
        zeroLine: 'None',
      },
      {
        kind: 'calendar',
        week: [],
        entries: [{ id: 'cal-1', title: 'Site visit', date: '2026-12-12', when: 'Sat' }],
        zeroLine: 'None',
      },
      {
        kind: 'checklist',
        done: 1,
        total: 2,
        items: [{ id: 'chk-1', title: 'Pub 78', state: 'done' }],
        zeroLine: 'None',
      },
      {
        kind: 'roster',
        total: 1,
        unit: 'org',
        members: [
          { id: 'ros-1', title: 'Oakland Pantry', status: { label: 'Active', tone: 'ok' } },
        ],
        byStatus: [],
        zeroLine: 'None',
      },
      { kind: 'goal', value: { display: '5.4%' }, target: 'of 5.0%', pct: 108, line: 'Payout' },
      {
        kind: 'setup',
        title: 'Wallet pass',
        message: 'Add pass',
        startLabel: 'Add',
        steps: [{ label: 'Verify', done: true }],
      },
      {
        kind: 'chart',
        headline: { display: '$100K' },
        plot: { variant: 'bars', columns: [{ label: 'Q1', values: [100] }] },
        plotLabel: 'Bars',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '78%' },
        plot: { variant: 'area', points: [70, 78], axis: ['2025', '2026'] },
        plotLabel: 'Area',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '7.4' },
        plot: { variant: 'spark', points: [7.1, 7.4] },
        plotLabel: 'Spark',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$50K' },
        plot: {
          variant: 'donut',
          rings: [{ id: 'r1', label: 'Unrestricted', display: '$50K', pct: 100 }],
        },
        plotLabel: 'Donut',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$245' },
        plot: {
          variant: 'meters',
          rows: [{ id: 'm1', label: 'Grocery', display: '$160', value: 160, max: 200 }],
        },
        plotLabel: 'Meters',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '84%' },
        plot: {
          variant: 'strip',
          parts: [{ id: 'p1', label: 'Program', display: '84%', value: 84 }],
        },
        plotLabel: 'Strip',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$150K' },
        plot: {
          variant: 'sankey',
          flow: {
            src: [['Pool', 150]],
            mid: [['Match', 150]],
            dst: [['Food', 150]],
            a: [[0, 0, 150]],
            b: [[0, 0, 150]],
          },
        },
        plotLabel: 'Sankey',
        zeroLine: 'None',
      },
      {
        kind: 'chart',
        headline: { display: '$144K' },
        plot: {
          variant: 'gantt',
          lanes: [
            {
              id: 'g1',
              label: 'Grant 1',
              sublabel: 'Q1-Q2',
              startPct: 0,
              widthPct: 50,
              tone: 's1',
              amountLabel: '$144K',
            },
          ],
          axis: ['Q1', 'Q2', 'Q4'],
        },
        plotLabel: 'Gantt',
        zeroLine: 'None',
      },
    ];

    for (const payload of payloads) {
      const rows = deriveCardRecordRows(
        card,
        { ...base, isEmpty: false, stencilPayload: payload },
        'Acme Cloud',
      );
      expect(rows.length).toBeGreaterThan(0);
    }

    const calRows = deriveCardRecordRows(
      card,
      {
        ...base,
        isEmpty: false,
        stencilPayload: {
          kind: 'calendar',
          week: [],
          entries: [{ id: 'cal-1', title: 'Site visit', date: '2026-12-12', when: 'Sat' }],
          zeroLine: 'None',
        },
      },
      'Acme Cloud',
    );
    expect(calRows[0]?.period).toBe('2026-12-12');
    expect(calRows[0]?.filterTokens).toContain('cal-1');
  });

  it('produces unique row IDs when two bars columns share the same label', () => {
    const card = findStakeholderRoom('corporate', 'giving')!.cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const rows = deriveCardRecordRows(
      card,
      {
        ...base,
        isEmpty: false,
        stencilPayload: {
          kind: 'chart',
          headline: { display: '$200K' },
          plot: {
            variant: 'bars',
            columns: [
              { label: 'Q1', values: [100] },
              { label: 'Q1', values: [200] },
            ],
          },
          plotLabel: 'Quarterly',
          zeroLine: 'None',
        },
      },
      'Acme Cloud',
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).not.toBe(rows[1]?.id);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(rows[0]?.filterTokens).toContain('Q1');
    expect(rows[1]?.filterTokens).toContain('Q1');
  });
});
