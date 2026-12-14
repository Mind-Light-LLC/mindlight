import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Clock, Landmark, Wallet } from 'lucide-react';
import { createContext, useContext, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import type { CardState } from './CardFrame';
import { WorkspaceCardPage } from './WorkspaceCardPage';
import type { WorkspaceCardPageProps } from './WorkspaceCardPage';
import * as customViewLoader from './customViewLoader';
import { createLocalCardLayoutStore } from './cardLayoutStore';
import type { CardLayoutStore } from './cardLayoutStore';
import type { SavedLayoutRow } from './gridTypes';
import { createSavedCardLayoutStore } from './savedCardLayoutStore';
import type { SavedLayoutApi } from './savedCardLayoutStore';
import { cardRegistry } from './cardModule';
import type { CardModule } from './cardModule';
import type { ExpandedCardStencil } from './stencils/expanded/expandedTypes';
import type { CardStencil } from './stencils/stencilTypes';
import {
  AUDITOR_READ_ONLY_CARD_POLICY,
  CASEWORKER_HOUSEHOLD_CARD_POLICY,
  DUAL_APPROVER_DISBURSEMENT_CARD_POLICY,
} from './cardAccessPolicy';
import { cardSize as s, defineCard } from './cardSizes';
import { philCantShowState } from './emptyDoor';
import { dispatchPhilCardCommand } from './usePhilCardCommands';

/** What the fixture page's data looks like: one read every card draws from. */
interface PageData {
  cash: number | null | undefined;
  failed: boolean;
  retry: () => void;
}
const PageDataContext = createContext<PageData>({ cash: 48250, failed: false, retry: () => {} });

function useCashState(): CardState {
  const data = useContext(PageDataContext);
  if (data.failed) return { status: 'error', retry: data.retry };
  if (data.cash === undefined) return { status: 'loading' };
  if (data.cash === null) return { status: 'empty', message: 'No bank account is connected yet.' };
  return { status: 'ready' };
}

const makeFaceStencil = (title: string): CardStencil => ({
  kind: 'figure',
  useModel: (view) => ({
    value: { display: `${title} face, ${view.sizeClass}, ${view.visibility}` },
    line: '',
  }),
});

const makeExpandedStencil = (title: string, sentence = ''): ExpandedCardStencil => ({
  kind: 'dossier-split',
  shape: 'compact',
  useModel: (ctx) => ({
    listTitle: title,
    items: [{ id: title, title: `${title} body`, sub: sentence, badge: 'Ok' }],
    selectedId: title,
    detail: {
      eyebrow: title,
      title: `${title} body`,
      subtitle: sentence,
      pairs: [],
      actions: [{ id: 'go-waiting', label: 'Go to waiting', tone: 'primary' }],
    },
    handlers: {
      onAction: (ev) => {
        if (ev.actionId === 'go-waiting') ctx.open('waiting');
      },
    },
    zeroLine: sentence || `${title} body`,
  }),
});

const money = { page: 'finances', group: 'money-totals' } as const;
const runway: CardModule = {
  card: defineCard({
    ...money,
    key: 'runway',
    title: 'Cash on hand',
    hasSummaryFace: true,
    size: {
      min: s(1, 1),
      max: s(4, 2),
      presets: [s(1, 1), s(2, 2), s(4, 2)],
      defaultSize: s(2, 2),
    },
  }),
  icon: Wallet,
  popup: {
    size: 'wide',
    sentence: 'Enough for four months.',
    source: 'From your bank accounts.',
    picture: true,
  },
  useCardState: useCashState,
  stencil: makeFaceStencil('Cash on hand'),
  expanded: makeExpandedStencil('Cash on hand', 'Enough for four months.'),
};
const waiting: CardModule = {
  card: defineCard({
    ...money,
    key: 'waiting',
    title: 'Waiting on you',
    hasSummaryFace: true,
    size: 'fixed',
  }),
  icon: Clock,
  popup: { size: 'lg' },
  useCardState: () => ({ status: 'ready' }),
  stencil: makeFaceStencil('Waiting on you'),
  expanded: makeExpandedStencil('Waiting on you'),
  viewOnly: (viewer) => (viewer.tier > 0 ? 'Finance' : null),
};
const payroll: CardModule = {
  ...waiting,
  card: defineCard({
    ...money,
    group: 'accounts-and-payroll',
    key: 'payroll',
    title: 'Payroll',
    size: 'fixed',
  }),
  icon: Landmark,
  stencil: makeFaceStencil('Payroll'),
  expanded: makeExpandedStencil('Payroll'),
  viewOnly: undefined,
};
const deadlines: CardModule = {
  ...waiting,
  stencil: makeFaceStencil('Deadlines'),
  expanded: makeExpandedStencil('Deadlines'),
  card: defineCard({
    key: 'deadlines',
    title: 'Deadlines',
    page: 'grants',
    group: 'grants',
    size: 'fixed',
  }),
  viewOnly: undefined,
};
const registry = cardRegistry('finances', [runway, waiting, payroll, deadlines]);
const DEFAULTS = ['runway', 'waiting', 'grants.deadlines'];

const onOpenCardChange = vi.fn<(key: string | null) => void>();
let store: CardLayoutStore;

interface HarnessProps extends Partial<WorkspaceCardPageProps> {
  data?: Partial<PageData>;
  openAtFirst?: string | null;
}

/** The page under a fixture data provider, with the open card held as a page would hold it. */
function Harness({ data, openAtFirst = null, ...props }: HarnessProps) {
  const [openCard, setOpenCard] = useState<string | null>(openAtFirst);
  return (
    <PageDataContext.Provider value={{ cash: 48250, failed: false, retry: () => {}, ...data }}>
      <WorkspaceCardPage
        registry={registry}
        defaults={DEFAULTS}
        store={store}
        orgKey="org-a"
        viewer={{ tier: 0, role: 'owner' }}
        label="Finances cards"
        openCard={openCard}
        onOpenCardChange={(key) => {
          onOpenCardChange(key);
          setOpenCard(key);
        }}
        {...props}
      />
    </PageDataContext.Provider>
  );
}

/** Renders and waits for the store to answer, so the grid is drawn. */
async function renderPage(props: HarnessProps = {}) {
  const view = render(<Harness {...props} />);
  await act(() => Promise.resolve());
  return view;
}

const titles = () =>
  screen.getAllByRole('listitem').map((cell) => within(cell).getByRole('heading').textContent);
const openButton = (title: string) => screen.getByRole('button', { name: `Open ${title}` });
const openSurface = () => screen.getByTestId('expanded-stencil-layer');
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

beforeEach(() => {
  onOpenCardChange.mockReset();
  resetOverlayRuntime();
  window.localStorage.clear();
  store = createLocalCardLayoutStore();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('WorkspaceCardPage', () => {
  it('draws the cards this person is shown, each with its module state and its own face', async () => {
    const retry = vi.fn();
    const { rerender } = await renderPage({ data: { cash: undefined } });
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Deadlines']);
    expect(screen.getByLabelText('Loading Cash on hand')).toBeInTheDocument();
    expect(screen.getByText('Waiting on you face, 1x1, full')).toBeInTheDocument();

    rerender(<Harness data={{ failed: true, retry }} />);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);

    rerender(<Harness data={{ cash: null }} />);
    expect(screen.getByText('No bank account is connected yet.')).toBeInTheDocument();

    rerender(<Harness />);
    expect(screen.getByText('Cash on hand face, large, full')).toBeInTheDocument();
  });

  it('hides a card from a person who may not see it, reads view-only, and offers the gallery', async () => {
    const gallery = vi.fn((keys: string[]) => <p>Gallery: {keys.join(', ')}</p>);
    await renderPage({ viewer: { tier: 3, role: 'staff' }, gallery });
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Deadlines']);
    expect(screen.getByText('Cash on hand face, large, summary')).toBeInTheDocument();
    expect(screen.getByText(/View only\. Finance can act on this\./)).toBeInTheDocument();
    expect(screen.getByText('Gallery: payroll')).toBeInTheDocument();
  });

  it('opens a card with Enter at its Open button, and gives focus back to it on close', async () => {
    await renderPage();
    const button = openButton('Cash on hand');
    button.focus();
    fireEvent.click(button);
    expect(onOpenCardChange).toHaveBeenLastCalledWith('runway');
    const surface = openSurface();
    expect(within(surface).getByRole('heading', { name: 'Cash on hand' })).toBeInTheDocument();
    expect(within(surface).getAllByText('Enough for four months.').length).toBeGreaterThan(0);
    expect(within(surface).getAllByText('Cash on hand body').length).toBeGreaterThan(0);

    escape();
    expect(onOpenCardChange).toHaveBeenLastCalledWith(null);
    await act(() => Promise.resolve());
    expect(document.activeElement).toBe(button);
  });

  it('opens on a click anywhere on the card that is not a control', async () => {
    await renderPage();
    fireEvent.click(screen.getByText('Waiting on you face, 1x1, full'));
    expect(onOpenCardChange).toHaveBeenLastCalledWith('waiting');
    expect(
      within(openSurface()).getByRole('heading', { name: 'Waiting on you' }),
    ).toBeInTheDocument();
    // The title is the drag handle, a control of its own, so a click on it does not open the card.
    escape();
    await act(() => Promise.resolve());
    fireEvent.click(screen.getByRole('button', { name: 'Cash on hand' }));
    expect(onOpenCardChange).toHaveBeenLastCalledWith(null);
  });

  it('does not open a card while arranging, so its title keeps the Open button room', async () => {
    await renderPage({ arranging: true });
    expect(screen.queryByRole('button', { name: /^Open / })).toBeNull();
    fireEvent.click(screen.getByText('Waiting on you face, 1x1, full'));
    expect(onOpenCardChange).not.toHaveBeenCalled();
    expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull();
  });

  it('opens the card a link names, in the gallery too, and never one hidden from this person', async () => {
    const { unmount } = await renderPage({ openAtFirst: 'payroll' });
    expect(within(openSurface()).getByRole('heading', { name: 'Payroll' })).toBeInTheDocument();
    escape();
    await act(() => Promise.resolve());
    // A gallery card has no button on the page to give focus back to, so the surface just closes.
    expect(onOpenCardChange).toHaveBeenLastCalledWith(null);
    unmount();

    await renderPage({ openAtFirst: 'payroll', viewer: { tier: 3, role: 'staff' } });
    expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull();
  });

  it('opens another card in place from an expanded stencil action and closes cleanly', async () => {
    await renderPage({ openAtFirst: 'runway' });
    fireEvent.click(within(openSurface()).getByRole('button', { name: 'Go to waiting' }));
    expect(onOpenCardChange).toHaveBeenLastCalledWith('waiting');
    expect(
      within(openSurface()).getByRole('heading', { name: 'Waiting on you' }),
    ).toBeInTheDocument();
    escape();
    expect(onOpenCardChange).toHaveBeenLastCalledWith(null);
  });

  it('arranges from its own control: remove sends focus on, add from the gallery focuses the new card, Done ends it', async () => {
    const onArrangingChange = vi.fn();
    await renderPage({ onArrangingChange });
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a card' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    expect(onArrangingChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Waiting on you from this page' }));
    expect(titles()).toEqual(['Cash on hand', 'Deadlines']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Deadlines' }));
    await act(() => Promise.resolve());
    const rows = await store.load({ orgKey: 'org-a', page: 'finances' });
    expect(rows.find((row) => row.key === 'waiting')?.removed).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Add a card' }));
    const sheet = screen.getByRole('dialog', { name: 'Add a card' });
    expect(
      within(sheet)
        .getAllByRole('button', { name: /^Add / })
        .map((b) => b.textContent),
    ).toEqual(['Waiting on you', 'Payroll'].map((title) => expect.stringContaining(title)));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add Payroll' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(titles()).toEqual(['Cash on hand', 'Deadlines', 'Payroll']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Payroll' }));
    expect(screen.getByText('Payroll is on the page, after the others.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onArrangingChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Arrange' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('leaves the Arrange control to a page that holds Arrange mode itself, and the gallery to one that draws its own', async () => {
    const { unmount } = await renderPage({ arranging: true });
    expect(screen.queryByRole('button', { name: /Arrange|Done/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add a card' })).toBeInTheDocument();
    unmount();
    await renderPage({ arranging: true, gallery: (keys) => <p>Gallery: {keys.join(', ')}</p> });
    expect(screen.queryByRole('button', { name: 'Add a card' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Deadlines from this page' }));
    expect(screen.getByText('Gallery: payroll, grants.deadlines')).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Waiting on you' }));
  });

  it('saves a change through the store, and a page opened later shows it', async () => {
    const { unmount } = await renderPage({ arranging: true });
    fireEvent.click(screen.getByRole('button', { name: /Change the size of Cash on hand/ }));
    expect(screen.getByText('Cash on hand face, large, full')).toBeInTheDocument();
    await act(() => Promise.resolve());
    const saved = await store.load({ orgKey: 'org-a', page: 'finances' });
    expect(saved.map((row) => [row.key, row.colSpan, row.rowSpan])).toEqual([
      ['runway', 4, 2],
      ['waiting', null, null],
      ['grants.deadlines', null, null],
    ]);
    unmount();

    await renderPage({ arranging: true });
    // The size is said by the corner, not written on the card: there is no size chip.
    const corner = screen.getByRole('button', { name: /Change the size of Cash on hand/ });
    expect(corner).toHaveAccessibleName('Change the size of Cash on hand, now 4 by 2');
    expect(corner).toHaveTextContent('');
  });

  it('says in plain words when the layout is kept on this device or could not be saved', async () => {
    let tell: ((notice: string) => void) | null = null;
    store = {
      load: () => Promise.resolve([]),
      save: () => Promise.reject(new Error('This device could not store the card layout.')),
      subscribe: (listener) => {
        tell = listener;
        return () => {};
      },
    };
    await renderPage({ arranging: true });
    expect(screen.queryByText(/not available/)).toBeNull();
    act(() => tell?.('The shared card layout is not available right now.'));
    expect(screen.getByText(/not available/)).toHaveTextContent(
      'The shared card layout is not available right now.',
    );

    fireEvent.click(screen.getByRole('button', { name: /Change the size of Cash on hand/ }));
    await act(() => Promise.resolve());
    expect(screen.getByText(/could not store/)).toHaveTextContent(
      'This device could not store the card layout.',
    );
  });

  it('renders the v8 unified header, lit-orb brief, bottom Arrange tray, and Build with Phil dialog when title is provided', async () => {
    const onBuildWithPhil = vi.fn();
    await renderPage({
      title: 'Finances',
      subtitle: 'Budgets, transactions, and financial health.',
      freshnessLabel: 'Updated just now',
      brief: (
        <>
          You can run for about <b>4.2 months</b> on money that is free to spend.
        </>
      ),
      onBuildWithPhil,
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Finances' })).toBeInTheDocument();
    expect(screen.getByText('Budgets, transactions, and financial health.')).toBeInTheDocument();
    expect(screen.getByText('Updated just now')).toBeInTheDocument();
    expect(screen.getByText('4.2 months')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');
    expect(within(tray).getByRole('button', { name: 'Add Payroll' })).toBeInTheDocument();
    fireEvent.click(within(tray).getByRole('button', { name: 'Build with Phil' }));
    const buildDialog = screen.getByRole('dialog');
    fireEvent.change(within(buildDialog).getByLabelText('What should this card do?'), {
      target: { value: 'Track pantry shelf items' },
    });
    fireEvent.click(within(buildDialog).getByTestId('grid-build-draft'));
    expect(onBuildWithPhil).toHaveBeenCalledWith('Track pantry shelf items');
  });

  it('holds the foot of the workspace while the tray is up, and centres the tray on the page', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const page = this.matches('[data-page="finances"][data-v8-arranging]');
      return page ? new DOMRect(216, 0, 1284, 900) : new DOMRect();
    });
    await renderPage({ title: 'Finances' });
    const root = document.documentElement;
    expect(root).not.toHaveAttribute('data-ml-foot-claimed');
    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');
    // The Phil bar reads this and steps down from under the tray (pillBar.module.css).
    expect(root).toHaveAttribute('data-ml-foot-claimed', 'true');
    // The page starts after the 216px rail, so its centre sits 108px right of the window's.
    expect(tray.style.getPropertyValue('--tray-center')).toBe('858px');
    expect(tray.style.getPropertyValue('--tray-width')).toBe('1120px');
    fireEvent.click(within(tray).getByTestId('grid-done'));
    expect(screen.queryByTestId('grid-tray')).toBeNull();
    expect(root).not.toHaveAttribute('data-ml-foot-claimed');
  });

  it('drags a card from the tray onto the page, and from the page back onto the tray', async () => {
    // jsdom lays nothing out: the cards sit in a row along the top, the tray along the foot.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.matches('[data-testid="grid-tray"]')) return new DOMRect(0, 700, 1000, 200);
      const place = this.matches('[role="listitem"]')
        ? Number((this as HTMLElement).style.order)
        : 0;
      return new DOMRect(250 * place, 0, 240, 172);
    });
    const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
    const drag = (from: Element, x: number, y: number) => {
      fireEvent.mouseDown(from, { button: 0, clientX: x, clientY: y });
      fireEvent.mouseMove(document, { clientX: x, clientY: y - 20 });
    };
    await renderPage({ title: 'Finances' });
    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');

    drag(within(tray).getByRole('button', { name: 'Add Payroll' }), 100, 800);
    expect(screen.getByText('Picked up Payroll from the gallery.')).toBeInTheDocument();
    expect(tray).not.toHaveAttribute('data-drop');
    fireEvent.mouseMove(document, { clientX: 900, clientY: 300 });
    fireEvent.mouseUp(document);
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Deadlines', 'Payroll']);
    expect(within(tray).queryByRole('button', { name: 'Add Payroll' })).toBeNull();
    await settle();

    // While arranging, a press on a card's face picks the card up.
    drag(screen.getByText('Waiting on you face, 1x1, full'), 300, 70);
    expect(tray).toHaveAttribute('data-drop', 'ready');
    expect(within(tray).getByText('Drop it here to take it off this page.')).toBeInTheDocument();
    fireEvent.mouseMove(document, { clientX: 300, clientY: 800 });
    expect(tray).toHaveAttribute('data-drop', 'over');
    fireEvent.mouseUp(document);
    expect(titles()).toEqual(['Cash on hand', 'Deadlines', 'Payroll']);
    expect(
      screen.getByText('Waiting on you is off the page and back in the gallery.'),
    ).toBeInTheDocument();
    expect(within(tray).getByRole('button', { name: 'Add Waiting on you' })).toBeInTheDocument();
    await settle();

    // A tile let go over the tray it came from goes back, and nothing is saved.
    drag(within(tray).getByRole('button', { name: 'Add Waiting on you' }), 100, 800);
    fireEvent.mouseUp(document);
    expect(titles()).toEqual(['Cash on hand', 'Deadlines', 'Payroll']);
    expect(screen.getByText('Waiting on you is back in the gallery.')).toBeInTheDocument();
    await settle();
  });

  it('offers the tray on a page with no cards, and takes its first card from it', async () => {
    await renderPage({ title: 'Finances', defaults: [] });
    expect(screen.getByTestId('grid-empty')).toHaveTextContent('Nothing here yet');
    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');
    fireEvent.click(within(tray).getByRole('button', { name: 'Add Payroll' }));
    expect(titles()).toEqual(['Payroll']);
    expect(screen.queryByTestId('grid-empty')).toBeNull();
  });

  it('hides Build with Phil for a UUID org when cards.build_with_phil is disabled', async () => {
    const hydrate = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(customViewLoader.customViewRuntimeLoader, 'load').mockResolvedValue({
      createCustomViewPageController: ({ hooks }) => {
        hooks.onStateChange({ buildEnabled: false, entries: [], notice: null });
        return { hydrate, startDraft: vi.fn(), dispose: vi.fn() };
      },
    });
    await renderPage({
      title: 'Finances',
      orgKey: '11111111-1111-4111-8111-111111111111',
    });
    await waitFor(() => expect(hydrate).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');
    expect(within(tray).queryByTestId('grid-build')).toBeNull();
  });

  it('drafts in-place without open-phil and opens dynamic custom card popups when parent openCard ignores unknown keys', async () => {
    const onOpenPhil = vi.fn();
    window.addEventListener('open-phil', onOpenPhil);
    const savedKey = 'view.33333333-3333-4333-8333-333333333333';
    const dynamicModule: CardModule = {
      card: defineCard({
        key: savedKey,
        title: 'Monthly giving trends',
        page: 'finances',
        group: 'grants',
        size: { min: s(1, 1), max: s(4, 2), defaultSize: s(2, 1) },
      }),
      icon: Wallet,
      popup: { size: 'wide', sentence: 'Aggregate monthly giving.' },
      useCardState: () => ({ status: 'ready' }),
      stencil: {
        kind: 'figure',
        useModel: () => ({ value: { display: 'Custom view face' }, line: '' }),
      },
      expanded: makeExpandedStencil('Monthly giving trends', 'Custom popup content'),
    };

    vi.spyOn(customViewLoader.customViewRuntimeLoader, 'load').mockResolvedValue({
      createCustomViewPageController: ({ hooks }) => ({
        hydrate: async () => {
          hooks.onStateChange({ buildEnabled: true, entries: [], notice: null });
        },
        startDraft: async (promptText: string) => {
          hooks.onStateChange({
            buildEnabled: true,
            entries: [
              {
                key: 'draft.phil-1',
                isDraft: true,
                module: {
                  ...dynamicModule,
                  card: { ...dynamicModule.card, key: 'draft.phil-1', title: 'Drafting card' },
                  stencil: {
                    kind: 'figure',
                    useModel: () => ({ value: { display: `Developing: ${promptText}` }, line: '' }),
                  },
                },
              },
            ],
            notice: null,
          });
          const savedEntry = { key: savedKey, isDraft: false, module: dynamicModule };
          hooks.onStateChange({ buildEnabled: true, entries: [savedEntry], notice: null });
          hooks.onDraftSaved('draft.phil-1', savedKey, savedEntry);
        },
        dispose: vi.fn(),
      }),
    });

    render(
      <PageDataContext.Provider value={{ cash: 48250, failed: false, retry: () => {} }}>
        <WorkspaceCardPage
          registry={registry}
          defaults={DEFAULTS}
          store={store}
          orgKey="pacific-harbor-community-trust"
          viewer={{ tier: 0, role: 'owner' }}
          label="Finances cards"
          title="Finances"
          openCard={null}
          onOpenCardChange={onOpenCardChange}
        />
      </PageDataContext.Provider>,
    );
    await act(() => Promise.resolve());

    fireEvent.click(screen.getByTestId('grid-arrange'));
    const tray = await screen.findByTestId('grid-tray');
    fireEvent.click(within(tray).getByTestId('grid-build'));
    fireEvent.change(screen.getByLabelText('What should this card do?'), {
      target: { value: 'Show monthly giving trends' },
    });
    fireEvent.click(screen.getByTestId('grid-build-draft'));

    await waitFor(() => expect(screen.getByText('Custom view face')).toBeInTheDocument());
    expect(onOpenPhil).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Custom view face'));
    const customLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(
      within(customLayer).getByRole('heading', { name: 'Monthly giving trends' }),
    ).toBeInTheDocument();
    expect(within(customLayer).getAllByText('Custom popup content').length).toBeGreaterThan(0);
    window.removeEventListener('open-phil', onOpenPhil);
  });

  it('opens popup for installed dynamic task.<uuid> cards', async () => {
    const taskKey = 'task.44444444-4444-4444-8444-444444444444';
    const taskModule: CardModule = {
      card: defineCard({
        key: taskKey,
        title: 'Grant reminder task',
        page: 'finances',
        group: 'grants',
        size: { min: s(2, 2), max: s(4, 3), defaultSize: s(2, 2) },
      }),
      icon: Wallet,
      popup: { size: 'wide', sentence: 'Checks grant deadlines.' },
      useCardState: () => ({ status: 'ready' }),
      stencil: {
        kind: 'figure',
        useModel: () => ({ value: { display: 'Custom task face' }, line: '' }),
      },
      expanded: makeExpandedStencil('Grant reminder task', 'Custom task popup'),
    };
    vi.spyOn(customViewLoader.customViewRuntimeLoader, 'load').mockResolvedValue({
      createCustomViewPageController: ({ hooks }) => ({
        hydrate: async () =>
          hooks.onStateChange({
            buildEnabled: true,
            entries: [{ key: taskKey, isDraft: false, module: taskModule }],
            notice: null,
          }),
        startDraft: async () => {},
        dispose: vi.fn(),
      }),
    });
    render(
      <PageDataContext.Provider value={{ cash: 48250, failed: false, retry: () => {} }}>
        <WorkspaceCardPage
          registry={registry}
          defaults={DEFAULTS}
          store={store}
          orgKey="pacific-harbor-community-trust"
          viewer={{ tier: 0, role: 'owner' }}
          label="Finances cards"
          title="Finances"
          openCard={null}
          onOpenCardChange={onOpenCardChange}
        />
      </PageDataContext.Provider>,
    );
    await waitFor(() => expect(screen.getByText('Custom task face')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Custom task face'));
    const taskLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(
      within(taskLayer).getByRole('heading', { name: 'Grant reminder task' }),
    ).toBeInTheDocument();
    expect(within(taskLayer).getAllByText('Custom task popup').length).toBeGreaterThan(0);
  });

  it('mounts the v8 card grid on frame 1 before store.load resolves, while legacy pages keep the loading skeleton', async () => {
    let resolveLoad!: (rows: SavedLayoutRow[]) => void;
    store = {
      load: () =>
        new Promise<SavedLayoutRow[]>((resolve) => {
          resolveLoad = resolve;
        }),
      save: () => Promise.resolve(),
    };

    // Legacy (!isV8Chrome) caller waits behind SurfaceState loading until store.load resolves.
    const legacy = render(<Harness />);
    expect(screen.getByLabelText('Loading Finances cards')).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    legacy.unmount();

    // V8 caller mounts CardGrid and all default + borrowed CardCells immediately on frame 1.
    render(<Harness title="Finances" />);
    expect(screen.queryByLabelText('Loading Finances cards')).toBeNull();
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Deadlines']);
    expect(screen.getByText('Cash on hand face, large, full')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-arrange')).toBeNull();

    // When store.load resolves with saved rows, the mounted grid updates in place and enables Arrange.
    await act(async () => {
      resolveLoad([
        { key: 'waiting', order: 0, colSpan: null, rowSpan: null, removed: false },
        { key: 'runway', order: 1, colSpan: 4, rowSpan: 2, removed: false },
      ]);
    });
    expect(titles()).toEqual(['Waiting on you', 'Cash on hand']);
    expect(screen.getByTestId('grid-arrange')).toBeInTheDocument();
  });

  it('renders cached saved layout on frame 1 across remounts and updates after background revalidation', async () => {
    const mkPlacement = (key: string, position: number, colSpan: number | null = null) => ({
      id: `id-${key}`,
      nonprofitId: 'org-a',
      tab: 'financials' as const,
      pageId: null,
      key: key as 'runway',
      position,
      pinned: false,
      colSpan,
      rowSpan: colSpan ? 2 : null,
      createdBy: 'user-1',
      deletedAt: null,
      createdAt: '2026-11-10T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
    });
    const loadMock = vi.fn().mockResolvedValueOnce({
      data: {
        arranged: true,
        placements: [mkPlacement('waiting', 0), mkPlacement('runway', 1, 4)],
        removed: [],
        removedCapped: false,
      },
      error: null,
    });
    const sharedApi = {
      layout: { load: loadMock, arrange: vi.fn() },
      placements: { keep: vi.fn(), remove: vi.fn(), move: vi.fn(), resize: vi.fn() },
    } as unknown as SavedLayoutApi;

    store = createSavedCardLayoutStore({ api: sharedApi });
    const first = await renderPage({ title: 'Finances' });
    expect(titles()).toEqual(['Waiting on you', 'Cash on hand']);
    first.unmount();

    // Next visit uses a fresh store on the same API and slow network revalidation.
    let resolveRevalidate!: (value: unknown) => void;
    loadMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRevalidate = resolve;
        }),
    );
    store = createSavedCardLayoutStore({ api: sharedApi });
    render(<Harness title="Finances" />);

    // Frame 1 hits synchronous peek cache: saved order + Arrange button are ready immediately.
    expect(titles()).toEqual(['Waiting on you', 'Cash on hand']);
    expect(screen.getByTestId('grid-arrange')).toBeInTheDocument();

    // Background revalidation delivers a teammate's updated card order.
    await act(async () => {
      resolveRevalidate({
        data: {
          arranged: true,
          placements: [
            mkPlacement('grants.deadlines', 0),
            mkPlacement('runway', 1, 2),
            mkPlacement('waiting', 2),
          ],
          removed: [],
          removedCapped: false,
        },
        error: null,
      });
    });
    expect(titles()).toEqual(['Deadlines', 'Cash on hand', 'Waiting on you']);
  });

  it('enforces per-card CardAccessPolicy before rendering card faces or opening pop-ups and marks auditor seats read-only', async () => {
    const household: CardModule = {
      ...waiting,
      card: defineCard({
        key: 'household',
        title: 'Household case file',
        page: 'cases',
        group: 'programs',
        hasSummaryFace: true,
        size: 'fixed',
        accessPolicy: CASEWORKER_HOUSEHOLD_CARD_POLICY,
      }),
      viewOnly: undefined,
    };
    const dualDisbursement: CardModule = {
      ...waiting,
      card: defineCard({
        key: 'disbursements',
        title: 'Dual-approver disbursements',
        page: 'finances',
        group: 'accounts-and-payroll',
        hasSummaryFace: true,
        size: 'fixed',
        accessPolicy: DUAL_APPROVER_DISBURSEMENT_CARD_POLICY,
      }),
      viewOnly: undefined,
    };
    const auditReceipts: CardModule = {
      ...waiting,
      card: defineCard({
        key: 'receipts',
        title: 'Audit trail receipts',
        page: 'auditing',
        group: 'money-totals',
        hasSummaryFace: true,
        size: 'fixed',
        accessPolicy: AUDITOR_READ_ONLY_CARD_POLICY,
      }),
      viewOnly: undefined,
    };
    const safetyRegistry = cardRegistry('finances', [household, dualDisbursement, auditReceipts]);
    const safetyDefaults = ['cases.household', 'disbursements', 'auditing.receipts'];

    // Unassigned caseworker cannot see household card or open it via deep-link
    const unassignedView = await renderPage({
      registry: safetyRegistry,
      defaults: safetyDefaults,
      viewer: { tier: 4, role: 'case_manager' },
      openAtFirst: 'cases.household',
    });
    expect(screen.queryByRole('listitem')).toBeNull();
    expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull();
    unassignedView.unmount();

    // Assigned caseworker sees household card and can open it, while disbursement & audit stay hidden
    const assignedView = await renderPage({
      registry: safetyRegistry,
      defaults: safetyDefaults,
      viewer: { tier: 4, role: 'case_manager', assignedCaseAccess: true },
    });
    expect(titles()).toEqual(['Household case file']);
    assignedView.unmount();

    // Auditor sees Audit trail receipts in read-only mode on face and inside ExpandedStencilSurface
    await renderPage({
      registry: safetyRegistry,
      defaults: safetyDefaults,
      viewer: { tier: 2, role: 'auditor' },
    });
    expect(titles()).toEqual(['Audit trail receipts']);
    expect(
      screen.getByText(/View only\. Compliance Leadership can act on this\./),
    ).toBeInTheDocument();
    fireEvent.click(openButton('Audit trail receipts'));
    expect(within(openSurface()).getByTestId('expanded-readonly-note')).toHaveTextContent(
      /Compliance Leadership can act/,
    );
  });

  it('responds to anywhere Phil card commands without opening Arrange mode first', async () => {
    const onBuildWithPhil = vi.fn();
    await renderPage({ title: 'Finances', onBuildWithPhil });

    act(() => {
      dispatchPhilCardCommand({
        action: 'create',
        page: 'finances',
        prompt: 'Show restricted grant spend by month',
      });
    });
    expect(onBuildWithPhil).toHaveBeenCalledWith('Show restricted grant spend by month');

    act(() => {
      dispatchPhilCardCommand({
        action: 'update',
        page: 'finances',
        cardKey: 'runway',
        patch: { title: 'Operating cash reserve', sentence: 'Focused on next 90 days.' },
      });
    });
    expect(titles()).toContain('Operating cash reserve');
    expect(screen.getByTestId('card-lens-sentence')).toHaveTextContent('Focused on next 90 days.');
    expect(
      screen.getByText('Phil updated Cash on hand lens. Reset to default anytime.'),
    ).toBeInTheDocument();
  });

  it('renders an empty card with footnote and without in-card action buttons through philCantShowState', async () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();
    const cantShowCard: CardModule = {
      ...waiting,
      card: defineCard({
        ...money,
        key: 'cant-show-demo',
        title: 'Parent consent forms',
        size: 'fixed',
      }),
      useCardState: () =>
        philCantShowState({
          message: 'No consent forms list is connected yet.',
          primary: { label: 'Create a list', onClick: onPrimary },
          secondary: { label: 'Import a spreadsheet', onClick: onSecondary },
          footnote: 'Phil looked in Students and Memory and files. Nothing on record.',
        }),
    };
    const emptyRegistry = cardRegistry('finances', [cantShowCard]);
    await renderPage({
      registry: emptyRegistry,
      defaults: ['cant-show-demo'],
      title: 'Finances',
      topLeftAction: <button type="button">Connect your bank and books</button>,
    });
    expect(screen.getByTestId('workspace-top-left-action')).toHaveTextContent(
      'Connect your bank and books',
    );
    expect(screen.getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(
      screen.getByText('Phil looked in Students and Memory and files. Nothing on record.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a list' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import a spreadsheet' })).toBeNull();
  });
});
