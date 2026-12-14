import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Clock, Landmark, Wallet } from 'lucide-react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { CardFrame } from './CardFrame';
import { CardGallery } from './CardGallery';
import type { GalleryCard } from './CardGallery';
import { CardGrid } from './CardGrid';
import { addCard, cardCatalog, defaultLayout, galleryKeys, visibleItems } from './cardLayout';
import { cardSize as s, defineCard } from './cardSizes';
import { galleryDragId, galleryKeyOf } from './gridHooks';
import type { CardLayout } from './gridTypes';

const money = { page: 'finances', group: 'money-totals' } as const;
const runway = defineCard({
  ...money,
  key: 'runway',
  title: 'Cash on hand',
  size: { min: s(1, 1), max: s(4, 2), defaultSize: s(2, 2) },
});
const payroll = defineCard({ ...money, key: 'payroll', title: 'Payroll', size: 'fixed' });
const deadlines = defineCard({
  key: 'deadlines',
  title: 'Deadlines',
  page: 'grants',
  group: 'grants',
  size: { min: s(1, 1), max: s(2, 2) },
});
const catalog = cardCatalog('finances', [runway, payroll, deadlines]);
const ICONS = { runway: Wallet, payroll: Landmark, 'grants.deadlines': Clock } as const;
const onLayoutChange = vi.fn<(layout: CardLayout) => void>();
const onClose = vi.fn();

function offered(layout: CardLayout): GalleryCard[] {
  return galleryKeys(layout, catalog).map((key) => ({
    key,
    card: catalog.get(key) as GalleryCard['card'],
    icon: ICONS[key as keyof typeof ICONS],
  }));
}

/** The grid with the gallery open over it, holding the layout as a page would. */
function Harness({ open = true }: { open?: boolean }) {
  const [layout, setLayout] = useState(() => defaultLayout(['runway'], catalog));
  const change = (next: CardLayout) => {
    onLayoutChange(next);
    setLayout(next);
  };
  return (
    <CardGrid
      label="Finances cards"
      layout={layout}
      catalog={catalog}
      viewer={{ tier: 0, role: 'owner' }}
      onLayoutChange={change}
      arranging
      renderCard={(slot) => (
        <CardFrame slot={slot} icon={Wallet} state={{ status: 'ready' }}>
          <p>{slot.card.title} face</p>
        </CardFrame>
      )}
      gallery={
        <CardGallery
          open={open}
          onClose={onClose}
          page="finances"
          cards={offered(layout)}
          onAdd={(key) => change(addCard(layout, key, catalog))}
        />
      }
    />
  );
}

const titles = () =>
  screen
    .getAllByRole('listitem')
    .flatMap((cell) =>
      within(cell).queryByRole('heading') ? [within(cell).getByRole('heading').textContent] : [],
    );
const sheet = () => screen.getByRole('dialog', { name: 'Add a card' });
const saved = () => visibleItems(onLayoutChange.mock.calls.at(-1)?.[0] ?? []).map((i) => i.key);

beforeEach(() => {
  onLayoutChange.mockReset();
  onClose.mockReset();
  resetOverlayRuntime();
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

describe('galleryDragId', () => {
  it('names the card behind a gallery tile and nothing else', () => {
    expect(galleryKeyOf(galleryDragId('grants.deadlines'))).toBe('grants.deadlines');
    expect(galleryKeyOf('runway')).toBeNull();
  });
});

describe('CardGallery', () => {
  it('lists the cards not on the page with their page colour, and adds one on a click', () => {
    render(<Harness />);
    const list = within(sheet()).getByRole('list', { name: 'Cards not on this page' });
    const tiles = within(list).getAllByRole('button');
    expect(tiles.map((tile) => tile.getAttribute('aria-label'))).toEqual([
      'Add Payroll',
      'Add Deadlines, from grants',
    ]);
    expect(tiles[0]?.getAttribute('data-page')).toBe('finances');
    expect(tiles[1]?.getAttribute('data-page')).toBe('grants');
    expect(within(list).getByText('One size')).toBeTruthy();
    expect(within(list).getByText('From Grants')).toBeTruthy();
    expect(document.activeElement).toBe(within(sheet()).getByRole('button', { name: 'Close' }));

    fireEvent.click(tiles[1] as HTMLElement);
    expect(saved()).toEqual(['runway', 'grants.deadlines']);
    expect(titles()).toEqual(['Cash on hand', 'Deadlines']);
    expect(within(sheet()).getAllByRole('button', { name: /^Add / })).toHaveLength(1);
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Add Payroll' }));
    expect(within(sheet()).getByText('Every card is already on this page.')).toBeTruthy();
  });

  it('closes from its Close button and on Escape, and renders nothing while closed', () => {
    const { rerender } = render(<Harness />);
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(<Harness open={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drags a tile onto the grid: the sheet closes, the card joins the page, and one save follows', async () => {
    render(<Harness />);
    const tile = within(sheet()).getByRole('button', { name: 'Add Payroll' });
    fireEvent.mouseDown(tile, { button: 0, clientX: 100, clientY: 600 });
    fireEvent.mouseMove(document, { clientX: 100, clientY: 580 });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(titles()).toEqual(['Cash on hand', 'Payroll']);
    expect(screen.getByText('Picked up Payroll from the gallery.')).toBeTruthy();
    expect(onLayoutChange).not.toHaveBeenCalled();
    fireEvent.mouseUp(document);
    expect(onLayoutChange).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual(['runway', 'payroll']);
    expect(screen.getByText('Dropped Payroll, place 2 of 2.')).toBeTruthy();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  });

  it('puts a tile back in the gallery when the drag is cancelled', async () => {
    render(<Harness />);
    const tile = within(sheet()).getByRole('button', { name: 'Add Payroll' });
    fireEvent.mouseDown(tile, { button: 0, clientX: 100, clientY: 600 });
    fireEvent.mouseMove(document, { clientX: 100, clientY: 500 });
    expect(titles()).toEqual(['Cash on hand', 'Payroll']);
    fireEvent.keyDown(document, { code: 'Escape', key: 'Escape' });
    expect(titles()).toEqual(['Cash on hand']);
    expect(screen.getByText('Payroll is back in the gallery.')).toBeTruthy();
    expect(onLayoutChange).not.toHaveBeenCalled();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  });
});
