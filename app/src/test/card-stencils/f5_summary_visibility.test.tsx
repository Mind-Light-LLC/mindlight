import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StencilGalleryPage } from '@features/design-previews';
import {
  CardFace,
  WorkspaceCardPage,
  cardRegistry,
  createLocalCardLayoutStore,
} from '@features/widgets';
import {
  assertStencilInvariants,
  makeStencilModule,
  makeTestCard,
  slotAt,
} from './stencilTestHarness';

afterEach(() => {
  document.documentElement.removeAttribute('data-ml-scene');
  window.history.replaceState(null, '', '/');
});

const WEEK = [
  { date: '2026-12-07', weekday: 'Mon', day: 7, count: 2, today: true },
  { date: '2026-12-08', weekday: 'Tue', day: 8, count: 1 },
  { date: '2026-12-09', weekday: 'Wed', day: 9, count: 0 },
  { date: '2026-12-10', weekday: 'Thu', day: 10, count: 0 },
  { date: '2026-12-11', weekday: 'Fri', day: 11, count: 0 },
  { date: '2026-12-12', weekday: 'Sat', day: 12, count: 0 },
  { date: '2026-12-13', weekday: 'Sun', day: 13, count: 0 },
];

describe('F5: Summary Visibility Privacy Boundary (Tier 1 & Tier 2)', () => {
  it('T1-1: actions summary renders Totals only. and suppresses item rows and foot button', () => {
    const mod = makeStencilModule('actions', {
      total: 4,
      unit: 'waiting on you',
      items: [{ id: 'a1', title: 'Private donor follow-up' }],
      zeroLine: 'Nothing waiting.',
      action: { label: 'Open all' },
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />,
    );
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Private donor follow-up')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    assertStencilInvariants(container, { expectSummary: true });
  });

  it('T1-2: feed summary renders count and Totals only. while withholding entry titles', () => {
    const mod = makeStencilModule('feed', {
      entries: [
        {
          id: 'f1',
          title: 'Secret donor pledge of $50,000',
          at: '2026-12-07T09:00:00Z',
          when: 'Today',
        },
      ],
      span: 'this week',
      zeroLine: 'Nothing changed.',
      action: { label: 'See everything' },
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />,
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText(/Secret donor pledge/)).toBeNull();
    assertStencilInvariants(container, { expectSummary: true });
  });

  it('T1-3: checklist summary renders progress and Totals only. while hiding item rows', () => {
    const mod = makeStencilModule('checklist', {
      done: 2,
      total: 5,
      items: [{ id: 'c1', title: 'Confidential board vote', state: 'blocked' }],
      zeroLine: 'Nothing left.',
      action: { label: 'Open checklist' },
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />,
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Confidential board vote')).toBeNull();
    assertStencilInvariants(container, { expectSummary: true });
  });

  it('T1-4: roster summary renders byStatus count chips and omits member names', () => {
    const mod = makeStencilModule('roster', {
      total: 18,
      unit: 'volunteers',
      members: [
        { id: 'r1', title: 'Maya Chen', status: { label: 'Active', tone: 'ok' } },
        { id: 'r2', title: 'Jordan Lee', status: { label: 'Pending', tone: 'warn' } },
      ],
      byStatus: [
        { label: 'Active', tone: 'ok', count: 14 },
        { label: 'Pending', tone: 'warn', count: 4 },
      ],
      zeroLine: 'No volunteers.',
    });
    render(<CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />);
    expect(screen.getByText('14 Active')).toBeInTheDocument();
    expect(screen.getByText('4 Pending')).toBeInTheDocument();
    expect(screen.queryByText('Maya Chen')).toBeNull();
    expect(screen.queryByText('Jordan Lee')).toBeNull();
  });

  it('T1-5: pipeline summary renders stage counts as static divs without interactive buttons', () => {
    const open = vi.fn();
    const mod = makeStencilModule('pipeline', {
      stages: [
        { id: 'draft', label: 'Drafting', count: 3, amount: '$24K' },
        { id: 'awarded', label: 'Awarded', count: 2, amount: '$50K' },
      ],
      line: '$74K in 5 grants',
      zeroLine: 'No grants.',
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={open} />,
    );
    expect(screen.getByText('Drafting')).toBeInTheDocument();
    expect(screen.getByText('Awarded')).toBeInTheDocument();
    expect(container.querySelectorAll('li button')).toHaveLength(0);
    expect(open).not.toHaveBeenCalled();
  });

  it('T2-1: calendar summary renders "<count> this week. Totals only." and static day spans', () => {
    const mod = makeStencilModule('calendar', {
      week: WEEK,
      entries: [{ id: 'e1', title: 'Private HR meeting', date: '2026-12-07', when: 'Today' }],
      zeroLine: 'Clear week.',
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={vi.fn()} />,
    );
    expect(screen.getByText('3 this week. Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Private HR meeting')).toBeNull();
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('T2-2: chart summary renders non-clickable slice divs across donut, meters, and strip', () => {
    const open = vi.fn();
    const plots = [
      {
        variant: 'donut' as const,
        rings: [{ id: 'd1', label: 'Restricted', display: '60%', pct: 60 }],
      },
      {
        variant: 'meters' as const,
        rows: [{ id: 'm1', label: 'Pantry', display: '$10K', value: 10, max: 20 }],
      },
      {
        variant: 'strip' as const,
        parts: [{ id: 's1', label: 'Programs', display: '80%', value: 80 }],
      },
    ];
    for (const plot of plots) {
      const mod = makeStencilModule('chart', {
        headline: { display: '$20K' },
        plot,
        plotLabel: 'Summary chart',
        zeroLine: 'Empty.',
      });
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2, { visibility: 'summary' })} open={open} />,
      );
      expect(container.querySelectorAll('ul button')).toHaveLength(0);
      unmount();
    }
  });

  it('T2-3: 1x1 roster summary omits Totals only. line while preserving byStatus chips', () => {
    const mod = makeStencilModule('roster', {
      total: 9,
      unit: 'staff',
      members: [{ id: 's1', title: 'Elena Martinez', status: { label: 'Active', tone: 'ok' } }],
      byStatus: [{ label: 'Active', tone: 'ok', count: 9 }],
      zeroLine: 'No staff.',
    });
    render(<CardFace module={mod} slot={slotAt(1, 1, { visibility: 'summary' })} open={vi.fn()} />);
    expect(screen.getByText('9 Active')).toBeInTheDocument();
    expect(screen.queryByText('Totals only.')).toBeNull();
    expect(screen.queryByText('Elena Martinez')).toBeNull();
  });

  it('T2-4: StencilGalleryPage roster summary withholds Maya Chen across all card sizes', () => {
    window.history.replaceState(null, '', '/__previews/card-stencils?stencil=roster&state=summary');
    const { container } = render(<StencilGalleryPage />);
    expect(screen.queryByText('Maya Chen')).toBeNull();
    expect(screen.getAllByText('Totals only.')).toHaveLength(3);
    assertStencilInvariants(container, { expectSummary: true });
  });

  it('T2-5: WorkspaceCardPage passes summary visibility to model hook for tier 5 viewer', async () => {
    const seenVisibilities: string[] = [];
    const card = makeTestCard({
      key: 'roster-summary',
      title: 'Team roster',
      page: 'team',
      group: 'grants',
      hasSummaryFace: true,
    });
    const mod = makeStencilModule(
      'actions',
      (view) => {
        seenVisibilities.push(view.visibility);
        return {
          total: 5,
          unit: 'team tasks',
          items: [{ id: 't1', title: 'Private payroll review' }],
          zeroLine: 'Nothing waiting.',
        };
      },
      { card },
    );
    const registry = cardRegistry('team', [mod]);
    render(
      <Suspense fallback={null}>
        <WorkspaceCardPage
          registry={registry}
          defaults={[{ key: 'roster-summary', size: { colSpan: 2, rowSpan: 2 } }]}
          store={createLocalCardLayoutStore()}
          orgKey="org-summary"
          viewer={{ tier: 5, role: 'volunteer' }}
          label="Team cards"
          openCard={null}
          onOpenCardChange={vi.fn()}
        />
      </Suspense>,
    );
    expect(await screen.findByText('Totals only.')).toBeInTheDocument();
    expect(seenVisibilities).toContain('summary');
    expect(screen.queryByText('Private payroll review')).toBeNull();
  });
});
