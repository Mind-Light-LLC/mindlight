import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimatedNumber } from './AnimatedNumber';
import { CardFrame } from './CardFrame';
import type { CardSlot, CardState } from './CardFrame';
import { CardGrid } from './CardGrid';
import type { CardGridProps } from './CardGrid';
import { cardCatalog, defaultLayout, visibleItems } from './cardLayout';
import { cardSize as s, defineCard } from './cardSizes';
import type { CardLayout } from './gridTypes';

const money = { page: 'finances', group: 'money-totals' } as const;
const fixed = { ...money, size: 'fixed' } as const;
const sizes = { min: s(1, 1), max: s(4, 2), presets: [s(1, 1), s(2, 1), s(2, 2), s(4, 2)] };
const catalog = cardCatalog('finances', [
  defineCard({ ...money, key: 'runway', title: 'Cash on hand', hasSummaryFace: true, size: sizes }),
  defineCard({ ...fixed, key: 'waiting', title: 'Waiting on you' }),
  defineCard({ ...fixed, key: 'payroll', title: 'Payroll', group: 'accounts-and-payroll' }),
  defineCard({ ...fixed, key: 'deadlines', title: 'Deadlines', page: 'grants', group: 'grants' }),
]);
const LAYOUT = defaultLayout(
  [{ key: 'runway', size: s(4, 2) }, 'waiting', 'payroll', 'grants.deadlines'],
  catalog,
);
const USD = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const;

let width = 1000;
let resized: Array<(entries: unknown[]) => void> = [];
const onLayoutChange = vi.fn<(layout: CardLayout) => void>();
/** The slot each card was last drawn with. */
const slots = new Map<string, CardSlot>();

function renderGrid(props: Partial<CardGridProps> = {}, states: Record<string, CardState> = {}) {
  return render(
    <CardGrid
      label="Finances cards"
      layout={LAYOUT}
      catalog={catalog}
      viewer={{ tier: 0, role: 'owner' }}
      onLayoutChange={onLayoutChange}
      renderCard={(slot) => {
        const { key } = slot.card;
        if (!slot.lifted) slots.set(key, slot);
        const state = states[key] ?? { status: 'ready' };
        const viewOnly = key === 'waiting' ? 'Finance' : undefined;
        return (
          <CardFrame slot={slot} icon={Wallet} state={state} viewOnly={viewOnly}>
            <AnimatedNumber value={48250} format={USD} />
          </CardFrame>
        );
      }}
      {...props}
    />,
  );
}

const cells = () =>
  screen.getAllByRole('listitem').sort((a, b) => Number(a.style.order) - Number(b.style.order));
const titles = () => cells().map((cell) => within(cell).getByRole('heading').textContent);
const spans = () => [cells()[0]?.style.gridColumn, cells()[0]?.style.gridRow].join(', ');
const saved = () =>
  visibleItems(onLayoutChange.mock.calls[0]?.[0] ?? []).map(
    (item) => `${item.key} ${item.colSpan}x${item.rowSpan}`,
  );
const touches = () => 'onTouchStart' in (slots.get('runway')?.controls.handle?.listeners ?? {});
const press = (code: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { code });
/** dnd kit starts listening for the arrow keys one tick after a card is picked up. */
const pickUp = async (title: string) => {
  screen.getByRole('button', { name: title }).focus();
  press('Space');
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
};

beforeEach(() => {
  width = 1000;
  resized = [];
  slots.clear();
  onLayoutChange.mockReset();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom has no pointer events. A mouse event carries the button and the position a drag reads.
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(notify: (entries: unknown[]) => void) {
        resized.push(notify);
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('CardGrid', () => {
  it('draws four, three, two and one column as it narrows, and no card wider than the grid', () => {
    renderGrid();
    const grid = screen.getByRole('list', { name: 'Finances cards' });
    expect([grid.style.gridAutoRows, grid.style.gap]).toEqual(['172px', '14px']);
    for (const [px, columns] of [
      [1000, 4],
      [720, 3],
      [500, 2],
      [320, 1],
    ] as const) {
      width = px;
      act(() => resized.forEach((notify) => notify([])));
      expect(grid.style.gridTemplateColumns).toBe(`repeat(${columns}, minmax(0, 1fr))`);
      expect(spans()).toBe(`span ${columns}, span 2`);
      expect(slots.get('runway')?.sizeClass).toBe(columns === 1 ? 'tall' : 'large');
    }
    expect(slots.get('runway')?.savedSize).toEqual(s(4, 2));
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Payroll', 'Deadlines']);
  });

  it('moves a card with the keyboard, saying where it is, and saves once when it is dropped', async () => {
    renderGrid();
    await pickUp('Cash on hand');
    expect(screen.getByText('Picked up Cash on hand, place 1 of 4.')).toBeTruthy();
    expect(slots.get('runway')?.controls.busy).toBe('moving');
    press('ArrowRight');
    press('ArrowDown');
    expect(titles()).toEqual(['Waiting on you', 'Payroll', 'Cash on hand', 'Deadlines']);
    // Only the order changes: the card keeps its place in the DOM, and so its focus.
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Cash on hand');
    expect(screen.getByText('Cash on hand, place 3 of 4.')).toBeTruthy();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    press('ArrowLeft');
    expect(onLayoutChange).not.toHaveBeenCalled();
    press('Space');
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual(['waiting 1x1', 'runway 4x2', 'payroll 1x1', 'grants.deadlines 1x1']);
    expect(screen.getByText('Dropped Cash on hand, place 2 of 4.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cash on hand' }));
    expect(slots.get('runway')?.controls.busy).toBeNull();
  });

  it('puts a card back on Escape, stops at either end, and does not save a move that changes nothing', async () => {
    renderGrid();
    await pickUp('Deadlines');
    press('ArrowRight');
    press('ArrowUp');
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Deadlines', 'Payroll']);
    press('Escape');
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Payroll', 'Deadlines']);
    expect(screen.getByText('Deadlines is back where it was.')).toBeTruthy();
    await pickUp('Cash on hand');
    press('ArrowLeft');
    press('ArrowRight');
    press('ArrowLeft');
    press('Enter');
    expect(onLayoutChange).not.toHaveBeenCalled();
  });

  it('trades places with the card under the pointer only when that brings it nearer, and saves on release', async () => {
    // jsdom lays nothing out, so cells sit side by side in flow order and the copy trails the pointer.
    let pointer = 0;
    const left = (cell: Element) => 250 * Number((cell as HTMLElement).style.order);
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return left(this);
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const copy = this.matches('[aria-hidden="true"]') ? pointer - 200 : 0;
      return new DOMRect(this.matches('[role="listitem"]') ? left(this) : copy, 0, 240, 172);
    });
    renderGrid();
    const drag = (x: number) => {
      pointer = x;
      fireEvent.mouseMove(document, { clientX: x, clientY: 20 });
    };
    const handle = screen.getByRole('button', { name: 'Waiting on you' });
    fireEvent.mouseDown(handle, { button: 0, clientX: 290, clientY: 20 });
    drag(300);
    drag(510);
    expect(titles()).toEqual(['Cash on hand', 'Waiting on you', 'Payroll', 'Deadlines']);
    drag(600);
    expect(titles()).toEqual(['Cash on hand', 'Payroll', 'Waiting on you', 'Deadlines']);
    drag(640);
    fireEvent.mouseUp(document);
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual(['runway 4x2', 'payroll 1x1', 'waiting 1x1', 'grants.deadlines 1x1']);
    // dnd kit swallows the click that ends a drag, and keeps doing so for 50ms.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  });

  it('steps a card through its sizes from a press on its corner, and gives a fixed card no corner', () => {
    const view = renderGrid();
    expect(touches()).toBe(false);
    view.unmount();
    const layout = defaultLayout(['runway', 'waiting'], catalog);
    const { container } = renderGrid({ arranging: true, layout });
    expect(touches()).toBe(true);
    const name = 'Change the size of Cash on hand, now 1 by 1';
    fireEvent.click(screen.getByRole('button', { name }));
    expect(saved()[0]).toBe('runway 2x1');
    expect(screen.getByText('Cash on hand is now 2 by 1.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /size of Waiting on you/ })).toBeNull();
    expect(container.querySelectorAll('[class*="corner"]')).toHaveLength(1);
    expect(slots.get('waiting')?.controls).toMatchObject({ onNextSize: null, onCornerDown: null });
  });

  it('keeps a click on the corner from resizing outside Arrange mode, and never takes the end of a drag for a press', () => {
    const layout = defaultLayout(['runway', 'waiting'], catalog);
    const name = 'Change the size of Cash on hand, now 1 by 1';
    const view = renderGrid({ layout });
    // Outside Arrange mode the corner is the mouse's, dragged: out of sight at rest (a
    // hidden control has no name to be found by), no tab stop, and a click on it is nothing.
    const resting = view.container.querySelector('[class*="corner"]') as HTMLElement;
    expect(resting.tabIndex).toBe(-1);
    fireEvent.click(resting);
    expect(onLayoutChange).not.toHaveBeenCalled();
    view.unmount();
    renderGrid({ arranging: true, layout });
    const corner = screen.getByRole('button', { name });
    expect(corner.tabIndex).toBe(0);
    fireEvent.pointerDown(corner, { button: 0, clientX: 300, clientY: 200 });
    fireEvent.pointerMove(corner, { clientX: 560, clientY: 200 });
    fireEvent.pointerUp(corner);
    fireEvent.click(corner, { detail: 1 });
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()[0]).toBe('runway 2x1');
  });

  it('picks a card up from anywhere on it in Arrange mode, but never from one of its controls', async () => {
    const face = (title: string) =>
      within(screen.getByRole('article', { name: title })).getByText('$48,250');
    const drag = (from: Element) => {
      fireEvent.mouseDown(from, { button: 0, clientX: 520, clientY: 80 });
      fireEvent.mouseMove(document, { clientX: 560, clientY: 80 });
    };
    const view = renderGrid();
    drag(face('Payroll'));
    expect(screen.queryByText(/^Picked up/)).toBeNull();
    fireEvent.mouseUp(document);
    view.unmount();
    renderGrid({ arranging: true });
    drag(screen.getByRole('button', { name: 'Remove Payroll from this page' }));
    expect(screen.queryByText(/^Picked up/)).toBeNull();
    fireEvent.mouseUp(document);
    drag(face('Payroll'));
    expect(screen.getByText('Picked up Payroll, place 3 of 4.')).toBeTruthy();
    fireEvent.keyDown(document, { code: 'Escape', key: 'Escape' });
    expect(screen.getByText('Payroll is back where it was.')).toBeTruthy();
    expect(onLayoutChange).not.toHaveBeenCalled();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
    // The keyboard still picks the card up from its title, where focus sits.
    await pickUp('Payroll');
    expect(slots.get('payroll')?.controls.busy).toBe('moving');
    press('Escape');
    expect(slots.get('payroll')?.controls.busy).toBeNull();
  });

  it('shows a remove control on every card in Arrange mode only, which sends the card to the gallery', () => {
    const view = renderGrid();
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    view.unmount();
    renderGrid({ arranging: true });
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Payroll from this page' }));
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual(['runway 4x2', 'waiting 1x1', 'grants.deadlines 1x1']);
    expect(onLayoutChange.mock.calls[0]?.[0].find((item) => item.key === 'payroll')).toMatchObject({
      removed: true,
      colSpan: 1,
      rowSpan: 1,
    });
    expect(screen.getByText('Payroll is off the page and back in the gallery.')).toBeTruthy();
  });

  it('stretches a copy of the card with its corner, lands on one of its sizes and saves once, on release', async () => {
    const { container } = renderGrid({ layout: defaultLayout(['runway', 'waiting'], catalog) });
    const corner = container.querySelector('[class*="corner"]') as HTMLElement;
    const copy = () => container.querySelector<HTMLElement>('[class*="stretch"]');
    const box = () => [copy()?.style.width, copy()?.style.height];
    fireEvent.pointerDown(corner, { button: 2, clientX: 300, clientY: 200 });
    expect(slots.get('runway')?.controls.busy).toBeNull();
    fireEvent.pointerDown(corner, { button: 0, clientX: 300, clientY: 200 });
    expect(slots.get('runway')?.controls.busy).toBe('resizing');
    expect(copy()).toBeNull();
    // The copy follows the pointer pixel for pixel. The card's place steps between its sizes.
    fireEvent.pointerMove(corner, { clientX: 560, clientY: 380 });
    expect(box()).toEqual(['499.5px', '352px']);
    fireEvent.pointerMove(corner, { clientX: 570, clientY: 381 });
    expect(box()).toEqual(['509.5px', '353px']);
    expect(spans()).toBe('span 2, span 2');
    fireEvent.pointerMove(corner, { clientX: 2000, clientY: 2000 });
    expect(box()).toEqual(['1000px', '358px']);
    expect(spans()).toBe('span 4, span 2');
    fireEvent.pointerCancel(corner);
    expect(spans()).toBe('span 1, span 1');
    expect(onLayoutChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(corner, { button: 0, clientX: 300, clientY: 200 });
    // Three columns by one row is not a size this card has, so it lands on two by one.
    fireEvent.pointerMove(corner, { clientX: 800, clientY: 210 });
    fireEvent.pointerUp(corner);
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual(['runway 2x1', 'waiting 1x1']);
    expect(slots.get('runway')?.controls.busy).toBeNull();
    // The copy glides onto the card's place, then gives way to the card.
    expect(copy()?.dataset.settling).toBe('true');
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 260)));
    expect(copy()).toBeNull();
  });

  it('does not draw a card hidden from the viewer, and keeps each card in the colour of its page', () => {
    renderGrid({ viewer: { tier: 4, role: 'staff' } });
    expect(titles()).toEqual(['Cash on hand', 'Deadlines']);
    expect(screen.queryByText('Payroll')).toBeNull();
    expect([slots.get('runway')?.visibility, slots.get('deadlines')?.visibility]).toEqual([
      'summary',
      'full',
    ]);
    const tints = ['Cash on hand', 'Deadlines'].map((title) =>
      screen.getByRole('article', { name: title }).style.getPropertyValue('--card-tint'),
    );
    expect(tints).toEqual(['rgba(34, 197, 94, 0.16)', 'rgba(155, 89, 182, 0.16)']);
  });
});

describe('CardFrame', () => {
  it('draws loading, could not load with a retry, nothing recorded with its door, and ready', () => {
    const retry = vi.fn();
    const record = vi.fn();
    const message = 'No payroll run is recorded yet.';
    renderGrid(
      {},
      {
        runway: { status: 'loading' },
        waiting: { status: 'error', retry },
        payroll: {
          status: 'empty',
          title: 'No payroll yet',
          message,
          action: { label: 'Record a run', onClick: record },
        },
      },
    );
    expect(screen.getByRole('status', { name: 'Loading Cash on hand' })).toBeTruthy();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Waiting on you could not load.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByText('No payroll yet')).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record a run' })).toBeNull();
    expect(
      within(screen.getByRole('article', { name: 'Deadlines' })).getByText('$48,250'),
    ).toBeTruthy();
    expect(screen.getAllByText('$48,250')).toHaveLength(1);
  });

  it('says a card is view-only and names who can act on it', () => {
    renderGrid();
    const waiting = screen.getByRole('article', { name: 'Waiting on you' });
    expect(within(waiting).getByText('View only. Finance can act on this.')).toBeTruthy();
    expect(screen.getAllByText(/View only/)).toHaveLength(1);
  });
});

describe('AnimatedNumber', () => {
  it('writes the number, and writes nothing for a value that is not a number', () => {
    const { container, rerender } = render(<AnimatedNumber value={1250.5} suffix=" a month" />);
    expect(screen.getByText('1,250.5 a month')).toBeTruthy();
    rerender(<AnimatedNumber value={Number.NaN} />);
    expect(container.innerHTML).toBe('');
  });
});
