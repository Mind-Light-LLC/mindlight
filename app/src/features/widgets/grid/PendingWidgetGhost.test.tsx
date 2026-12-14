import { render, screen, waitFor, within } from '@testing-library/react';
import { Clock } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilWorkItemRow } from '@api';
import type { CardSlot } from './CardFrame';
import { createLocalCardLayoutStore } from './cardLayoutStore';
import { cardRegistry } from './cardModule';
import type { CardModule } from './cardModule';
import { cardSize, defineCard } from './cardSizes';

const listAgentWorkItems = vi.fn();
const flagState = { on: false };

vi.mock('@api', () => ({
  agentTaskFeed: { listAgentWorkItems: (...args: unknown[]) => listAgentWorkItems(...args) },
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, nonprofitId: string | null) =>
    key === 'phil.widget_create' && Boolean(nonprofitId) && flagState.on,
}));
vi.mock('@api/domains/auth', () => ({
  getSessionUserAuth: async () => ({ data: { user: { id: 'asker' } }, error: null }),
}));

const { PENDING_GHOST_LINE, PendingWidgetGhost, renderPendingGhost } =
  await import('./PendingWidgetGhost');
const { pendingWidgetDrafts } = await import('./usePendingWidgetDrafts');
const { WorkspaceCardPage } = await import('./WorkspaceCardPage');

const ORG = '11111111-1111-4111-8111-111111111111';

function pendingRow(over: Partial<PhilWorkItemRow> = {}): PhilWorkItemRow {
  return {
    id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    nonprofit_id: ORG,
    capability_key: 'stage_widget_create',
    status: 'pending_approval',
    requested_by: 'asker',
    title: 'Stage widget',
    created_at: '2026-12-10T10:00:00Z',
    draft_action: {
      taskAction: {
        target: 'stage_widget_create',
        args: { name: 'Spring Gala RSVPs', kind: 'view', tab: 'events', face: 'goal' },
      },
    },
    ...over,
  } as PhilWorkItemRow;
}

describe('PendingWidgetGhost', () => {
  it('names the card and says where it lands', () => {
    render(<PendingWidgetGhost title="Spring Gala RSVPs" sizeClass="wide" />);
    const ghost = screen.getByTestId('pending-widget-ghost');
    expect(ghost).toHaveTextContent('Spring Gala RSVPs');
    expect(ghost).toHaveTextContent(PENDING_GHOST_LINE);
    expect(ghost).toHaveAttribute('data-size', 'wide');
    expect(ghost).toHaveAccessibleName(/waiting for approval/);
    expect(ghost).not.toHaveAttribute('data-ghost');
    expect(within(ghost).queryByRole('button')).toBeNull();
  });

  it('draws only for a slot that is a pending draft', () => {
    const drafts = pendingWidgetDrafts([pendingRow()], {
      page: 'events',
      pageId: null,
      userId: 'asker',
    });
    const draft = drafts[0];
    if (!draft) throw new Error('expected a draft');
    const slot = { card: draft.card, sizeClass: 'wide' } as CardSlot;
    expect(renderPendingGhost(drafts, slot)).not.toBeNull();
    const other = { ...slot, card: { ...draft.card, key: 'runway' } } as CardSlot;
    expect(renderPendingGhost(drafts, other)).toBeNull();
    expect(renderPendingGhost([], slot)).toBeNull();
  });
});

const rsvps: CardModule = {
  card: defineCard({
    key: 'rsvps',
    title: 'RSVPs',
    page: 'events',
    group: 'programs',
    hasSummaryFace: true,
    size: { min: cardSize(1, 1), max: cardSize(2, 2), defaultSize: cardSize(1, 1) },
  }),
  icon: Clock,
  popup: { size: 'lg' },
  useCardState: () => ({ status: 'ready' }),
  stencil: {
    kind: 'figure',
    useModel: () => ({ value: { display: '12' }, line: 'RSVPs face' }),
  },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'RSVPs',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};
const registry = cardRegistry('events', [rsvps]);

function renderPage() {
  return render(
    <WorkspaceCardPage
      registry={registry}
      defaults={['rsvps']}
      store={createLocalCardLayoutStore()}
      orgKey={ORG}
      viewer={{ tier: 1, role: 'staff' }}
      label="Events cards"
      openCard={null}
      onOpenCardChange={() => undefined}
    />,
  );
}

describe('WorkspaceCardPage with a pending widget draft', () => {
  beforeEach(() => {
    localStorage.clear();
    listAgentWorkItems.mockReset();
    listAgentWorkItems.mockResolvedValue({ data: [pendingRow()], error: null });
  });

  it('matches main with phil.widget_create off: no read, no ghost', async () => {
    flagState.on = false;
    renderPage();
    const grid = await screen.findByRole('list', { name: 'Events cards' });
    await screen.findByText('RSVPs face');
    expect(within(grid).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByTestId('pending-widget-ghost')).toBeNull();
    expect(listAgentWorkItems).not.toHaveBeenCalled();
  });

  it('shows the ghost after the cards, at the landing size, with the flag on', async () => {
    flagState.on = true;
    // A desktop-wide grid, so the ghost is not narrowed to one column.
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
    renderPage();
    const ghost = await screen.findByTestId('pending-widget-ghost');
    expect(ghost).toHaveTextContent('Spring Gala RSVPs');
    const grid = screen.getByRole('list', { name: 'Events cards' });
    const cells = within(grid).getAllByRole('listitem');
    expect(cells).toHaveLength(2);
    const cell = ghost.closest('[role="listitem"]') as HTMLElement;
    expect(cell.style.gridColumn).toBe('span 2');
    expect(cell.style.gridRow).toBe('span 1');
    expect(Number(cell.style.order)).toBeGreaterThan(0);
    width.mockRestore();
  });

  it('drops the ghost once the draft is decided', async () => {
    flagState.on = true;
    renderPage();
    await screen.findByTestId('pending-widget-ghost');
    listAgentWorkItems.mockResolvedValue({
      data: [pendingRow({ status: 'rejected' })],
      error: null,
    });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(screen.queryByTestId('pending-widget-ghost')).toBeNull());
  });
});
