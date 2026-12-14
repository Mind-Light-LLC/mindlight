import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { adaptStencilPayload } from './stakeholderStencilPayloads';
import type {
  StakeholderChartPlotPayload,
  StakeholderStencilPayload,
} from './stakeholderStencilModels';

describe('stakeholderStencilPayloads', () => {
  it('adapts all 10 stencil payloads in full mode and redacts detail in summary mode', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const onSetupStart = vi.fn();

    const payloads: StakeholderStencilPayload[] = [
      {
        kind: 'figure',
        value: { display: '$240K' },
        line: 'Private ledger line',
        actionLabel: 'Open',
      },
      {
        kind: 'actions',
        total: 1,
        unit: 'to review',
        items: [{ id: 'a1', title: 'Secret donor review', iconName: 'ShieldCheck' }],
        zeroLine: 'Clear',
        actionLabel: 'Review',
      },
      {
        kind: 'feed',
        entries: [
          { id: 'f1', title: 'Signed by Maya', at: '2026-12-08T09:00:00Z', when: '1h ago' },
          { id: 'f2', title: 'Updated filing', at: '2026-12-07T09:00:00Z', when: '1d ago' },
        ],
        span: 'this week',
        zeroLine: 'None',
        actionLabel: 'Log',
      },
      {
        kind: 'pipeline',
        stages: [{ id: 'open', label: 'Open', count: 2 }],
        line: 'Private pipeline note',
        zeroLine: 'Empty',
        actionLabel: 'View',
      },
      {
        kind: 'calendar',
        week: [{ date: '2026-12-08', weekday: 'Tue', day: 8, count: 1 }],
        entries: [{ id: 'c1', title: 'Private site visit', date: '2026-12-08', when: '2 PM' }],
        zeroLine: 'Clear',
        actionLabel: 'Schedule',
      },
      {
        kind: 'chart',
        headline: { display: '$120K' },
        line: 'Private chart note',
        plot: { variant: 'spark', points: [10, 20] },
        plotLabel: 'Trend',
        zeroLine: 'None',
        actionLabel: 'Chart',
      },
      {
        kind: 'checklist',
        done: 1,
        total: 2,
        items: [{ id: 'k1', title: 'Private item', state: 'done' }],
        zeroLine: 'None',
        actionLabel: 'Check',
      },
      {
        kind: 'roster',
        total: 1,
        unit: 'partners',
        members: [{ id: 'r1', title: 'Alice Doe', status: { label: 'Active', tone: 'ok' } }],
        byStatus: [{ label: 'Active', tone: 'ok', count: 1 }],
        zeroLine: 'None',
        actionLabel: 'Roster',
      },
      {
        kind: 'goal',
        value: { display: '5.2%' },
        target: 'of 5.0%',
        pct: 104,
        line: 'Private goal note',
        actionLabel: 'Goal',
      },
      {
        kind: 'setup',
        title: 'Connect feed',
        message: 'Private setup guide',
        startLabel: 'Start',
        steps: [{ label: 'Link bank', done: false }],
      },
    ];

    for (const payload of payloads) {
      const full = adaptStencilPayload(card, payload, false, { onSetupStart });
      const summary = adaptStencilPayload(card, payload, true, { onSetupStart });
      expect(full.kind).toBe(payload.kind);
      expect(summary.kind).toBe(payload.kind);

      if (summary.kind === 'figure' || summary.kind === 'pipeline' || summary.kind === 'setup') {
        if (summary.kind === 'setup') {
          expect(summary.model.message).toBe('Totals only.');
          expect(summary.model.steps).toBeUndefined();
          summary.model.start.run();
          expect(onSetupStart).toHaveBeenCalledWith(card.emptyState.actionTarget, card);
        } else {
          expect(summary.model.line).toBe('Totals only.');
          expect(summary.model.action).toBeUndefined();
        }
      } else if (summary.kind === 'feed') {
        expect(summary.model.entries).toHaveLength(2);
        expect(summary.model.entries[0]?.title).toBe('Activity item');
        expect(summary.model.action).toBeUndefined();
      } else if (summary.kind === 'actions' || summary.kind === 'checklist') {
        expect(summary.model.items).toEqual([]);
        expect(summary.model.action).toBeUndefined();
      } else if (summary.kind === 'calendar') {
        expect(summary.model.entries).toEqual([]);
        expect(summary.model.action).toBeUndefined();
      } else if (summary.kind === 'roster') {
        expect(summary.model.members).toEqual([]);
        expect(summary.model.action).toBeUndefined();
      } else if (summary.kind === 'chart' || summary.kind === 'goal') {
        expect(summary.model.line).toBeUndefined();
        expect(summary.model.action).toBeUndefined();
      }
    }
  });

  it('redacts setup.title, chart.headline.unit, chart.plotLabel, and chart plot labels across all 8 variants in summary mode', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const canary = 'Alice Johnson';

    const setupSummary = adaptStencilPayload(
      card,
      {
        kind: 'setup',
        title: `${canary} Workspace`,
        message: 'Secret guide',
        startLabel: 'Start',
        steps: [{ label: canary, done: true }],
      },
      true,
    );
    expect(setupSummary.kind).toBe('setup');
    if (setupSummary.kind === 'setup') {
      expect(setupSummary.model.title).toBe(card.title);
      expect(setupSummary.model.title).not.toContain(canary);
    }

    const plots: StakeholderChartPlotPayload[] = [
      { variant: 'bars', columns: [{ label: canary, values: [1, 2] }], series: [canary] },
      { variant: 'area', points: [1, 2], axis: [canary, 'Q2'] },
      { variant: 'spark', points: [1, 2] },
      { variant: 'strip', parts: [{ id: 'p1', label: canary, display: '50%', value: 50 }] },
      { variant: 'donut', rings: [{ id: 'r1', label: canary, display: '50%', pct: 50 }] },
      {
        variant: 'meters',
        rows: [{ id: 'm1', label: canary, display: '50%', value: 50, max: 100 }],
      },
      {
        variant: 'sankey',
        flow: {
          src: [[canary, 10]],
          mid: [[canary, 10]],
          dst: [[canary, 10]],
          a: [[0, 0, 10]],
          b: [[0, 0, 10]],
        },
      },
      {
        variant: 'gantt',
        lanes: [
          {
            id: 'g1',
            label: canary,
            sublabel: canary,
            startPct: 0,
            widthPct: 50,
            tone: 's1',
            amountLabel: '$10K',
          },
        ],
        axis: [canary, 'Mid', 'End'],
      },
    ];

    for (const plot of plots) {
      const adapted = adaptStencilPayload(
        card,
        {
          kind: 'chart',
          headline: { display: '$10K', unit: `${canary} leads` },
          line: 'Detail',
          plot,
          plotLabel: `${canary} plot`,
          zeroLine: 'None',
        },
        true,
      );
      expect(adapted.kind).toBe('chart');
      if (adapted.kind === 'chart') {
        expect(adapted.model.headline.unit).toBeUndefined();
        expect(adapted.model.plotLabel).toBe(card.title);
        expect(JSON.stringify(adapted.model)).not.toContain(canary);
      }
    }
  });
});
