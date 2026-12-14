import { Suspense, useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  WorkspaceCardPage,
  cardRegistry,
  createLocalCardLayoutStore,
  type CardPopupFilter,
  type ExpandedCardStencil,
} from '@features/widgets';
import {
  SAMPLE_WEEK,
  TEST_STILL_CONTROLS,
  assertStencilInvariants,
  makeStencilModule,
  makeTestCard,
  slotAt,
} from './stencilTestHarness';

function renderPage(
  registry: ReturnType<typeof cardRegistry>,
  defaults: (string | { key: string; size: { colSpan: number; rowSpan: number } })[],
  orgKey: string,
  extra?: { title?: string; openCard?: string | null; onBuildWithPhil?: () => void },
) {
  const store = createLocalCardLayoutStore();
  function Host() {
    const [openCard, setOpenCard] = useState<string | null>(extra?.openCard ?? null);
    return (
      <Suspense fallback={null}>
        <WorkspaceCardPage
          registry={registry}
          defaults={defaults}
          store={store}
          orgKey={orgKey}
          viewer={{ tier: 0, role: 'founder' }}
          label="Workspace cards"
          title={extra?.title}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          onBuildWithPhil={extra?.onBuildWithPhil}
        />
      </Suspense>
    );
  }
  return render(<Host />);
}

describe('F6: Pop-up Filter Handoff & Tray/Lift Guard (Tier 1 & Tier 2)', () => {
  it('T1-1: passes { item } from actions, feed, roster, and checklist rows', () => {
    const cases = [
      makeStencilModule('actions', {
        total: 1,
        unit: 'waiting',
        items: [{ id: 'act-42', title: 'Approve receipt' }],
        zeroLine: 'None.',
      }),
      makeStencilModule('feed', {
        entries: [
          { id: 'feed-7', title: 'Gift received', at: '2026-12-07T08:00:00Z', when: 'Today' },
        ],
        span: 'this week',
        zeroLine: 'None.',
      }),
      makeStencilModule('roster', {
        total: 1,
        unit: 'volunteers',
        members: [{ id: 'ros-9', title: 'Sam Rivera', status: { label: 'Active', tone: 'ok' } }],
        byStatus: [{ label: 'Active', tone: 'ok', count: 1 }],
        zeroLine: 'None.',
      }),
      makeStencilModule('checklist', {
        done: 0,
        total: 1,
        items: [{ id: 'chk-3', title: 'Upload 990', state: 'due' }],
        zeroLine: 'None.',
      }),
    ];
    const expectedIds = ['act-42', 'feed-7', 'ros-9', 'chk-3'];
    cases.forEach((mod, idx) => {
      const open = vi.fn();
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2)} open={open} />,
      );
      fireEvent.click(container.querySelector('li button') as HTMLElement);
      expect(open).toHaveBeenCalledWith({ item: expectedIds[idx] });
      unmount();
    });
  });

  it('T1-2: passes { category } from PipelineStencil stages and ChartStencil slices', () => {
    const openPipeline = vi.fn();
    const pipeline = makeStencilModule('pipeline', {
      stages: [{ id: 'submitted', label: 'Submitted', count: 4 }],
      line: '4 grants',
      zeroLine: 'None.',
    });
    const { unmount } = render(
      <CardFace module={pipeline} slot={slotAt(2, 2)} open={openPipeline} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Submitted/ }));
    expect(openPipeline).toHaveBeenCalledWith({ category: 'submitted' });
    unmount();

    const openChart = vi.fn();
    const chart = makeStencilModule('chart', {
      headline: { display: '64%' },
      plot: {
        variant: 'donut',
        rings: [{ id: 'unrestricted', label: 'Unrestricted', display: '64%', pct: 64 }],
      },
      plotLabel: 'Funds',
      zeroLine: 'None.',
    });
    render(<CardFace module={chart} slot={slotAt(2, 2)} open={openChart} />);
    fireEvent.click(screen.getByRole('button', { name: /Unrestricted/ }));
    expect(openChart).toHaveBeenCalledWith({ category: 'unrestricted' });
  });

  it('T1-3: CalendarStencil passes { period } from week days and { item, period } from entries', () => {
    const open = vi.fn();
    const calendar = makeStencilModule('calendar', {
      week: [...SAMPLE_WEEK],
      entries: [{ id: 'cal-1', title: 'Board packet due', date: '2026-12-07', when: 'Today' }],
      zeroLine: 'Clear.',
    });
    render(<CardFace module={calendar} slot={slotAt(2, 2)} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: /Mon/ }));
    expect(open).toHaveBeenCalledWith({ period: '2026-12-07' });
    fireEvent.click(screen.getByRole('button', { name: /Board packet due/ }));
    expect(open).toHaveBeenCalledWith({ item: 'cal-1', period: '2026-12-07' });
  });

  it('T1-4: StencilButton at rowSpan > 1 forwards action.target into open callback', () => {
    const open = vi.fn();
    const mod = makeStencilModule('figure', {
      value: { display: '$24,000' },
      line: 'Restricted balance',
      action: { label: 'Inspect restricted', target: { category: 'restricted' } },
    });
    render(<CardFace module={mod} slot={slotAt(2, 2)} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect restricted' }));
    expect(open).toHaveBeenCalledWith({ category: 'restricted' });
  });

  it('T1-5: WorkspaceCardPage forwards row filter to ExpandedStencilSurface and restores focus on close', async () => {
    let seenFilter: CardPopupFilter | undefined;
    const probeExpanded: ExpandedCardStencil = {
      kind: 'dossier-split',
      shape: 'compact',
      useModel: (ctx) => {
        seenFilter = ctx.initialFilter;
        return {
          listTitle: 'Waiting',
          items: [
            {
              id: 'probe',
              title: ctx.initialFilter?.item ?? 'none',
              sub: 'Filter probe',
              badge: 'Active',
            },
          ],
          selectedId: 'probe',
          detail: {
            eyebrow: 'Probe',
            title: ctx.initialFilter?.item ?? 'none',
            subtitle: 'Reviewing item',
            pairs: [],
            actions: [{ id: 'done', label: 'Done reviewing', tone: 'primary' }],
          },
          handlers: {
            onAction: (ev) => {
              if (ev.actionId === 'done') ctx.collapse();
            },
          },
          zeroLine: 'None.',
        };
      },
    };
    const card = makeTestCard({ key: 'waiting', title: 'Waiting on you', page: 'grants' });
    const mod = makeStencilModule(
      'actions',
      {
        total: 1,
        unit: 'waiting',
        items: [{ id: 'grant-99', title: 'Sign grant agreement' }],
        zeroLine: 'None.',
      },
      { card, expanded: probeExpanded },
    );
    const registry = cardRegistry('grants', [mod]);
    renderPage(registry, [{ key: 'waiting', size: { colSpan: 2, rowSpan: 2 } }], 'org-popup');
    const openBtn = await screen.findByRole('button', { name: 'Open Waiting on you' });
    openBtn.focus();
    fireEvent.click(screen.getByRole('button', { name: /^Sign grant agreement/ }));
    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(layer).toHaveTextContent('grant-99');
    expect(seenFilter).toEqual({ item: 'grant-99' });
    fireEvent.click(screen.getByRole('button', { name: 'Done reviewing' }));
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('data-opens', 'grants.waiting'),
    );
  });

  it('T2-1: controls.arranging = true disables all interactive stencil rows, days, and buttons', () => {
    const open = vi.fn();
    const run = vi.fn();
    const arrangingSlot = slotAt(2, 2, { controls: { ...TEST_STILL_CONTROLS, arranging: true } });
    const calMod = makeStencilModule('calendar', {
      week: [...SAMPLE_WEEK],
      entries: [{ id: 'c1', title: 'Grant due', date: '2026-12-07', when: 'Today' }],
      zeroLine: 'None.',
    });
    const actMod = makeStencilModule('actions', {
      total: 1,
      unit: 'waiting',
      items: [{ id: 'i1', title: 'Review budget' }],
      zeroLine: 'None.',
      action: { label: 'Open all' },
    });
    const setupMod = makeStencilModule('setup', {
      title: 'Start setup',
      message: 'Connect.',
      start: { label: 'Connect now', run },
    });
    for (const mod of [actMod, calMod, setupMod]) {
      const { container, unmount } = render(
        <CardFace module={mod} slot={arrangingSlot} open={open} />,
      );
      expect(assertStencilInvariants(container, { expectArranging: true })).toBe(1);
      unmount();
    }
    expect(open).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('T2-2: slot.lifted = true suppresses inner buttons while retaining visible text', () => {
    const mod = makeStencilModule('pipeline', {
      stages: [{ id: 'draft', label: 'Drafting', count: 2 }],
      line: '2 applications',
      zeroLine: 'None.',
      action: { label: 'See pipeline' },
    });
    const { container } = render(
      <CardFace module={mod} slot={slotAt(2, 2, { lifted: true })} open={vi.fn()} />,
    );
    expect(screen.getByText('Drafting')).toBeInTheDocument();
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('T2-3: WorkspaceCardPage Arrange mode renders V8CardTray with non-nested 1x1 preview tiles', async () => {
    const shown = makeTestCard({ key: 'shown', title: 'Shown card', page: 'programs' });
    const hidden = makeTestCard({ key: 'hidden', title: 'Hidden card', page: 'programs' });
    const registry = cardRegistry('programs', [
      makeStencilModule('figure', { value: { display: '12' }, line: 'Active.' }, { card: shown }),
      makeStencilModule(
        'actions',
        {
          total: 2,
          unit: 'waiting',
          items: [{ id: 'h1', title: 'Review intake' }],
          zeroLine: 'None.',
        },
        { card: hidden },
      ),
    ]);
    renderPage(registry, ['shown'], 'org-tray', { title: 'Programs', onBuildWithPhil: vi.fn() });
    fireEvent.click(await screen.findByRole('button', { name: 'Arrange' }));
    const tray = await screen.findByTestId('grid-tray');
    const tile = within(tray).getByTestId('grid-tray-hidden');
    expect(tile.querySelector('button')).toBeNull();
    expect(assertStencilInvariants(tile, { expectArranging: true })).toBe(1);
  });

  it('T2-4: ExpandedStencilSurface opens cleanly when popup.picture is true without rendering a duplicate interactive face', async () => {
    const card = makeTestCard({ key: 'pic', title: 'Pipeline picture', page: 'grants' });
    const mod = makeStencilModule(
      'pipeline',
      {
        stages: [{ id: 'draft', label: 'Drafting', count: 3 }],
        line: '3 in draft',
        zeroLine: 'None.',
      },
      { card, picture: true },
    );
    renderPage(cardRegistry('grants', [mod]), ['pic'], 'org-pic', { openCard: 'pic' });
    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(layer).toBeInTheDocument();
    expect(layer.querySelector('[data-stencil="pipeline"]')).toBeNull();
  });

  it('T2-5: CardFrame hides Open button during Arrange mode', () => {
    const card = makeTestCard({ key: 'arrange-frame', title: 'Arranging card', page: 'home' });
    const still = { card, controls: { ...TEST_STILL_CONTROLS, arranging: false } };
    const { rerender } = render(
      <CardFrame
        slot={slotAt(1, 1, still)}
        icon={Inbox}
        state={{ status: 'ready' }}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Open Arranging card' })).toBeInTheDocument();
    rerender(
      <CardFrame
        slot={slotAt(1, 1, { card, controls: { ...TEST_STILL_CONTROLS, arranging: true } })}
        icon={Inbox}
        state={{ status: 'ready' }}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Open Arranging card' })).toBeNull();
  });
});
