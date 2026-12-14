import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { parseBlueprint } from '@features/widgets';
import CardGridPreviewPage from './CardGridPreviewPage';
import { PREVIEW_DEFAULTS, PREVIEW_MODULES, PREVIEW_REGISTRY } from './cardGridPreviewFixtures';

const PREVIEW_TEST_PACK = parseBlueprint({
  id: 'housing-placements',
  workspace: {
    name: 'Housing Placements',
    subtitle: 'Referral to signed lease, with the landlords and grants behind each move.',
    intro: '**38 of 60 households** housed this contract year.',
    iconId: 'housing',
    colorId: 'cyan',
    phil_placeholder: 'Ask about placements, landlords, or funding',
  },
  lists: [],
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 2 },
      face: 'funnel',
      source: {
        kind: 'existing',
        dataset: 'cases_caseload',
        listKey: null,
        label: 'From Case Management, 62 households',
      },
      headline: '23 searching now',
      rows: [
        { kind: 'subline', text: '62 referred, not yet housed.' },
        { kind: 'stage', label: 'Referred', count: 62, pct: 100, valueLabel: '62 · 100%' },
      ],
      outcome: 'card',
    },
    {
      key: 'unit-inspections',
      title: 'Unit inspections',
      group: 'programs',
      hasSummaryFace: true,
      grid: { cols: 2, rows: 1 },
      face: 'cantshow',
      source: {
        kind: 'none',
        dataset: null,
        listKey: null,
        label: 'Phil checked Case Management',
      },
      headline: "Phil can't show this yet",
      rows: [{ kind: 'description', text: 'Want a list for unit inspections?' }],
      actions: ['Create a list', 'Not now'],
      outcome: 'needs_data',
    },
  ],
});

function open(query: string) {
  window.history.replaceState(null, '', `/__previews/card-grid${query}`);
  return render(<CardGridPreviewPage />);
}

const grid = () => screen.findByRole('list', { name: 'Finances cards' });
const titles = async () =>
  within(await grid())
    .getAllByRole('listitem')
    .map((cell) => within(cell).getByRole('heading').textContent);

beforeEach(() => {
  resetOverlayRuntime();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1200);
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
  document.documentElement.removeAttribute('data-ml-scene');
});

describe('the card grid fixtures', () => {
  it('cover every size class, a fixed and a resizable card, every state and a view-only card', () => {
    const cards = PREVIEW_MODULES.map((module) => module.card);
    const sizes = PREVIEW_DEFAULTS.map((seed) => {
      const key = typeof seed === 'string' ? seed : seed.key;
      const card = PREVIEW_REGISTRY.catalog.get(key);
      return card ? `${card.defaultSize.colSpan}x${card.defaultSize.rowSpan}` : 'missing';
    });
    expect(new Set(sizes)).toEqual(new Set(['1x1', '2x1', '1x2', '2x2']));
    expect(cards.some((card) => card.fixed)).toBe(true);
    expect(cards.some((card) => !card.fixed)).toBe(true);
    const states = PREVIEW_MODULES.map((module) => module.useCardState().status);
    expect(new Set(states)).toEqual(new Set(['loading', 'error', 'empty', 'ready']));
    expect(PREVIEW_MODULES.filter((m) => m.viewOnly?.({ tier: 0 }))).toHaveLength(1);
    expect(PREVIEW_REGISTRY.catalog.has('grants.deadlines')).toBe(true);
  });
});

describe('CardGridPreviewPage', () => {
  it('says it is sample data and draws the page in the evening by default, with the gallery waiting', async () => {
    open('');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('evening');
    expect(screen.getByText(/Sample cards/)).toBeInTheDocument();
    expect(await titles()).toEqual([
      'Cash on hand',
      'Money coming in',
      'Waiting on you',
      'Funds and restrictions',
      'Spending to sort',
      'Program budgets',
      'Payroll',
      'Deadlines',
    ]);
    expect(screen.getByText('$48,250')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading Funds and restrictions')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Spending to sort could not load.');
    expect(screen.getByText('No program budget is recorded yet.')).toBeInTheDocument();
    expect(screen.getByText(/View only\. Finance can act on this\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a card' }));
    const sheet = screen.getByRole('dialog', { name: 'Add a card' });
    expect(within(sheet).getAllByRole('button', { name: /^Add / })).toHaveLength(3);
  });

  it('opens in Arrange mode in the morning scene, and opens the card a link names', async () => {
    open('?scene=morning&arrange=1&card=runway');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
    await grid();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /Arrange|Done/ })).toBeNull();
    const layer = screen.getByTestId('expanded-stencil-layer');
    expect(within(layer).getAllByRole('heading', { name: 'Cash on hand' }).length).toBeGreaterThan(
      0,
    );
    expect(within(layer).getByText('Enough for four months.')).toBeInTheDocument();
    fireEvent.click(within(layer).getByRole('button', { name: 'Go to Money coming in' }));
    expect(
      within(screen.getByTestId('expanded-stencil-layer')).getAllByRole('heading', {
        name: 'Money coming in',
      }).length,
    ).toBeGreaterThan(0);
    await act(() => Promise.resolve());
  });

  it('renders a workspace blueprint pack when ?pack=<id>&scene=morning is provided', async () => {
    window.history.replaceState(
      null,
      '',
      '/__previews/card-grid?pack=housing-placements&scene=morning',
    );
    render(
      <CardGridPreviewPage
        resolvePack={(id) => (id === 'housing-placements' ? PREVIEW_TEST_PACK : null)}
      />,
    );
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
    const packGrid = await screen.findByRole('list', { name: 'Housing Placements cards' });
    expect(
      within(packGrid)
        .getAllByRole('listitem')
        .map((cell) => within(cell).getByRole('heading').textContent),
    ).toEqual(['Households searching', 'Unit inspections']);
    expect(screen.getByText('23 searching now')).toBeInTheDocument();
    expect(screen.getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(screen.getByTestId('custom-workspace-surface')).toHaveAttribute('data-color-id', 'cyan');
  });

  it('shows an honest missing-pack notice when ?pack= names an unknown pack', () => {
    open('?pack=does-not-exist&scene=morning');
    expect(screen.getByTestId('card-grid-preview-pack-missing')).toHaveTextContent(
      'Unknown workspace pack: does-not-exist',
    );
  });
});
