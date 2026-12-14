import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import {
  adaptStakeholderCardToCardStencil,
  adaptStakeholderCardToStencil,
  stencilSlotForStakeholderCard,
  stencilViewForSpan,
} from './stakeholderStencilAdapter';
import type { StakeholderStencilPayload } from './stakeholderStencilModels';

describe('stakeholderStencilAdapter', () => {
  it('maps card size spans onto StencilView sizes, all 4 presets, and discipline CardPages', () => {
    expect(stencilViewForSpan('1x1')).toMatchObject({ sizeClass: '1x1', visibility: 'full' });
    expect(stencilViewForSpan('2x1')).toMatchObject({ sizeClass: 'wide', visibility: 'full' });
    expect(stencilViewForSpan('2x2')).toMatchObject({ sizeClass: 'large', visibility: 'full' });
    expect(stencilViewForSpan('4x1')).toMatchObject({
      size: { colSpan: 4, rowSpan: 1 },
      sizeClass: 'wide',
    });

    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const slot = stencilSlotForStakeholderCard(card, '2x1', false, {
      kind: 'foundation',
      visibility: 'summary',
    });
    expect(slot.card.page).toBe('grants');
    expect(slot.visibility).toBe('summary');
    expect(slot.card.presets).toHaveLength(4);
  });

  it('adapts legacy chart-bearing cards onto chart and headline-only cards onto figure', () => {
    const card = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    const fig = adaptStakeholderCardToStencil(card, {
      ...base,
      isEmpty: false,
      headlineValue: '6.4 mo',
      headlineUnit: 'runway',
      subline: 'Unrestricted cash',
      chart: null,
    });
    expect(fig.kind).toBe('figure');

    const chart = adaptStakeholderCardToStencil(card, {
      ...base,
      isEmpty: false,
      headlineValue: '$218K',
      headlineUnit: 'operating',
      subline: 'Plaid synced',
      chart: {
        kind: 'donut',
        ariaLabel: 'Cash',
        slices: [
          { label: 'Unrestricted', value: 70, displayValue: '$218K' },
          { label: 'Restricted', value: 30, displayValue: '$84K' },
        ],
      },
    });
    expect(chart.kind).toBe('chart');
  });

  it('adapts all 10 stencilPayload kinds, enforces summary redaction, and preserves feed length', () => {
    const card = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[0].cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const summaryView = stencilViewForSpan('2x1', 'summary');
    const onSetupStart = vi.fn();

    const payloads: StakeholderStencilPayload[] = [
      {
        kind: 'figure',
        value: { display: '3,840', unit: 'baskets' },
        line: 'Private detail line',
        actionLabel: 'Open details',
      },
      {
        kind: 'actions',
        total: 2,
        unit: 'to approve',
        items: [{ id: 'a1', title: 'Approve Jane Doe grant', iconName: 'ShieldCheck' }],
        zeroLine: 'Nothing waiting',
        actionLabel: 'Review all',
      },
      {
        kind: 'feed',
        entries: [
          { id: 'f1', title: 'Signed by Alice Smith', at: '2026-12-07T10:00:00Z', when: '2h ago' },
          { id: 'f2', title: 'Uploaded receipt #99', at: '2026-12-06T10:00:00Z', when: '1d ago' },
        ],
        span: 'this week',
        zeroLine: 'No entries',
        actionLabel: 'Open log',
      },
      {
        kind: 'pipeline',
        stages: [{ id: 'open', label: 'Open', count: 3, amount: '$120K' }],
        line: 'Alice Smith docket',
        zeroLine: 'No stages',
        actionLabel: 'Inspect',
      },
      {
        kind: 'calendar',
        week: [{ date: '2026-12-08', weekday: 'Tue', day: 8, count: 1, today: true }],
        entries: [{ id: 'c1', title: 'Site visit with Bob', date: '2026-12-08', when: 'Today' }],
        zeroLine: 'Clear',
      },
      {
        kind: 'chart',
        headline: { display: '$412K' },
        line: 'Oakland Pantry detail',
        plot: { variant: 'spark', points: [10, 20, 30] },
        plotLabel: 'Trend',
        zeroLine: 'No chart',
      },
      {
        kind: 'checklist',
        done: 2,
        total: 3,
        items: [{ id: 'k1', title: 'CA AB 488 check', state: 'done' }],
        zeroLine: 'None',
      },
      {
        kind: 'roster',
        total: 2,
        unit: 'members',
        members: [
          {
            id: 'r1',
            title: 'Maya Lin',
            status: { label: 'Active', tone: 'ok' },
            kind: 'person',
          },
        ],
        byStatus: [{ label: 'Active', tone: 'ok', count: 2 }],
        zeroLine: 'No members',
      },
      {
        kind: 'goal',
        value: { display: '5.4%' },
        target: 'of 5.0%',
        pct: 108,
        line: 'Private trustee note',
      },
      {
        kind: 'setup',
        title: 'Build a workspace',
        message: 'Detailed guide',
        startLabel: 'Describe',
        actionTarget: 'genesis:describe',
        steps: [{ label: 'Step 1', done: true }],
      },
    ];

    for (const payload of payloads) {
      const resolved = { ...base, isEmpty: false, stencilPayload: payload };
      const full = adaptStakeholderCardToStencil(
        card,
        resolved,
        stencilViewForSpan('2x2', 'full'),
        {
          onSetupStart,
        },
      );
      expect(full.kind).toBe(payload.kind);

      const cardStencil = adaptStakeholderCardToCardStencil(card, resolved, { onSetupStart });
      expect(cardStencil.kind).toBe(payload.kind);
      const summaryModel = cardStencil.useModel(summaryView);

      if (payload.kind === 'feed') {
        const feedModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'feed' }
        >['model'];
        expect(feedModel.entries).toHaveLength(2);
        expect(feedModel.entries[0]?.title).toBe('Activity item');
        expect(feedModel.action).toBeUndefined();
      } else if (payload.kind === 'actions') {
        const actionsModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'actions' }
        >['model'];
        expect(actionsModel.items).toEqual([]);
        expect(actionsModel.total).toBe(2);
        expect(actionsModel.action).toBeUndefined();
      } else if (payload.kind === 'roster') {
        const rosterModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'roster' }
        >['model'];
        expect(rosterModel.members).toEqual([]);
        expect(rosterModel.byStatus).toHaveLength(1);
      } else if (payload.kind === 'calendar') {
        const calModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'calendar' }
        >['model'];
        expect(calModel.entries).toEqual([]);
        expect(calModel.week).toHaveLength(1);
      } else if (payload.kind === 'checklist') {
        const chkModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'checklist' }
        >['model'];
        expect(chkModel.items).toEqual([]);
        expect(chkModel.done).toBe(2);
      } else if (payload.kind === 'setup') {
        const setupModel = summaryModel as Extract<
          ReturnType<typeof adaptStakeholderCardToStencil>,
          { kind: 'setup' }
        >['model'];
        expect(setupModel.steps).toBeUndefined();
        setupModel.start.run();
        expect(onSetupStart).toHaveBeenCalledWith('genesis:describe', card);
      }
    }
  });
});
