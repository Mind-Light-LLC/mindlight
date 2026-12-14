import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Landmark } from 'lucide-react';
import { Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import {
  CardFace,
  ExpandedStencilSurface,
  WorkspaceCardPage,
  cardRegistry,
  cardSize as s,
  createLocalCardLayoutStore,
  defineCard,
  placementKey,
} from '@features/widgets';
import type {
  CardModule,
  CardSlot,
  CardSpec,
  CardViewer,
  ExpandedStencilContext,
} from '@features/widgets';
import { HomeShellProvider } from '../../homeShell';

const workspace = vi.hoisted(() => ({ data: vi.fn() }));
vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceDataOptional: workspace.data }));

import { borrowCard, keyOnHome, sameAccess } from './borrowCard';
import type { BorrowedCardSpec, BorrowedHost, BorrowedHostProps } from './borrowCard';

const NONPROFIT = { id: 'np-1', name: 'Harbor Light' };
const GIFTS = [{ id: 'g1', amount: 100 }];
const CASH: CardSpec = {
  key: 'runway',
  title: 'Cash on hand',
  page: 'finances',
  group: 'money-totals',
  size: { min: s(1, 1), max: s(4, 2), presets: [s(1, 1), s(2, 2), s(4, 2)], defaultSize: s(2, 2) },
};
const setActiveTab = vi.fn();

function dummyHost(): BorrowedHost {
  return function DummyHost(_props: BorrowedHostProps) {
    return null;
  };
}

function borrowed(load: BorrowedCardSpec['load']): CardModule {
  const popup = { size: 'wide' as const, sentence: 'How long the money lasts.' };
  return borrowCard({ card: CASH, icon: Landmark, popup, load });
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function Shell({ children }: { children: ReactNode }) {
  return <HomeShellProvider value={{ setActiveTab, userId: 'u-1' }}>{children}</HomeShellProvider>;
}

function slotOf(module: CardModule, sizeClass: CardSlot['sizeClass'] = '1x1'): CardSlot {
  const size = s(1, 1);
  return {
    card: module.card,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
  };
}

beforeEach(() => {
  setActiveTab.mockReset();
  workspace.data.mockReturnValue({ nonprofit: NONPROFIT, donations: GIFTS });
});

describe('borrowCard', () => {
  it("keeps the page's colour, group, sizes and metadata, saved on Home as <page>.<key>", () => {
    const card = borrowed(() => new Promise(() => undefined));
    expect(card.card).toEqual(defineCard(CASH));
    expect(placementKey(card.card, 'home')).toBe('finances.runway');
    expect(cardRegistry('home', [card]).catalog.get('finances.runway')).toBe(card.card);
    expect(card.icon).toBe(Landmark);
    expect(card.popup).toEqual({ size: 'wide', sentence: 'How long the money lasts.' });
    expect(card.stencil?.kind).toBe('figure');
    expect(card.expanded?.kind).toBe('action-queue');
    expect(keyOnHome('donors', 'directory')).toBe('donors.directory');
    expect(keyOnHome('donors', 'grants.matches')).toBe('grants.matches');
    expect(sameAccess(defineCard(CASH), defineCard(CASH))).toBe(true);
    expect(sameAccess(defineCard({ ...CASH, group: 'donor-detail' }), defineCard(CASH))).toBe(
      false,
    );
  });

  it('loads the page only once the card is drawn, says it is loading, and retries a failure', async () => {
    const first = deferred<BorrowedHost>();
    const second = deferred<BorrowedHost>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const card = borrowed(load);
    expect(load).not.toHaveBeenCalled();
    const { result } = renderHook(() => card.useCardState(), { wrapper: Shell });
    expect(result.current).toEqual({ status: 'loading' });
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => first.reject(new Error('offline')));
    const failed = result.current;
    if (failed.status !== 'error') throw new Error('expected the failed state');
    act(() => failed.retry());
    expect(result.current).toEqual({ status: 'loading' });
    await act(async () => second.resolve(dummyHost()));
    expect(result.current).toEqual({ status: 'ready' });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('renders the closed figure stencil and says so when no organization is open', async () => {
    const card = borrowed(() => Promise.resolve(dummyHost()));
    const { rerender } = render(
      <Shell>
        <CardFace module={card} slot={slotOf(card, 'wide')} />
      </Shell>,
    );
    expect(await screen.findByText('How long the money lasts.')).toBeInTheDocument();

    workspace.data.mockReturnValue({ nonprofit: null, donations: [] });
    rerender(
      <Shell>
        <CardFace module={card} slot={slotOf(card, 'wide')} />
      </Shell>,
    );
    expect(
      screen.getByText('Cash on hand shows once an organization is open.'),
    ).toBeInTheDocument();
  });

  it('renders the expanded action-queue stencil, handles retry on failure, and jumps to the owning workspace', async () => {
    const first = deferred<BorrowedHost>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(dummyHost());
    const card = borrowed(load);
    if (!card.expanded) throw new Error('expected expanded stencil');
    const collapse = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: card.card,
      page: card.card.page,
      visibility: 'full',
      collapse,
      open: vi.fn(),
    };
    render(
      <Shell>
        <ExpandedStencilSurface
          stencil={card.expanded}
          context={ctx}
          title={card.card.title}
          icon={card.icon}
          page={card.card.page}
        />
      </Shell>,
    );
    await act(async () => first.reject(new Error('offline')));
    expect(screen.getByRole('alert')).toHaveTextContent('Cash on hand could not load.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('How long the money lasts.')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);

    const buttons = screen.getAllByRole('button', { name: 'Open Finances' });
    fireEvent.click(buttons[0]);
    expect(setActiveTab).toHaveBeenCalledWith('financials');
    expect(collapse).toHaveBeenCalledTimes(1);
  });
});

describe('a borrowed card on a card page', () => {
  const LEADER: CardViewer = { tier: 0, role: 'founder' };
  const onOpenCardChange = vi.fn<(key: string | null) => void>();

  function Page({ card, viewer = LEADER }: { card: CardModule; viewer?: CardViewer }) {
    const [openCard, setOpenCard] = useState<string | null>(null);
    const [store] = useState(createLocalCardLayoutStore);
    return (
      <Shell>
        <Suspense fallback={null}>
          <WorkspaceCardPage
            registry={cardRegistry('home', [card])}
            defaults={[{ key: 'finances.runway', size: s(1, 1) }]}
            store={store}
            orgKey="np-1"
            viewer={viewer}
            label="Home cards"
            openCard={openCard}
            expandedStencil
            onOpenCardChange={(key) => {
              onOpenCardChange(key);
              setOpenCard(key);
            }}
          />
        </Suspense>
      </Shell>
    );
  }

  beforeEach(() => {
    onOpenCardChange.mockReset();
    resetOverlayRuntime();
    window.localStorage.clear();
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('PointerEvent', MouseEvent);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("is named in its page's colour, loads its page when drawn, and opens in place from the keyboard", async () => {
    const user = userEvent.setup();
    const pending = deferred<BorrowedHost>();
    const load = vi.fn(() => pending.promise);
    render(<Page card={borrowed(load)} />);
    const heading = await screen.findByRole('heading', { name: 'Cash on hand' });
    expect(heading.closest('article')).toHaveAttribute('data-page', 'finances');
    expect(screen.getByRole('status', { name: 'Loading Cash on hand' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(dummyHost()));
    expect(await screen.findByText('How long the money lasts.')).toBeInTheDocument();
    screen.getByRole('button', { name: 'Open Cash on hand' }).focus();
    await user.keyboard('{Enter}');
    expect(onOpenCardChange).toHaveBeenLastCalledWith('finances.runway');
    const expanded = await screen.findByRole('region', { name: 'Cash on hand, expanded' });
    expect(within(expanded).getByTestId('expanded-action-queue')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenCardChange).toHaveBeenLastCalledWith(null);
  });

  it('never loads its page for a viewer the card is hidden from', async () => {
    const load = vi.fn(() => new Promise<BorrowedHost>(() => undefined));
    render(<Page card={borrowed(load)} viewer={{ tier: 5, role: 'volunteer' }} />);
    await screen.findByRole('list', { name: 'Home cards' });
    await act(() => Promise.resolve());
    expect(screen.queryByRole('heading', { name: 'Cash on hand' })).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});
