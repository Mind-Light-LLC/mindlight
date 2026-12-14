import { act, fireEvent, render, screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSlot } from '../CardFrame';
import type { CardModule } from '../cardModule';
import { cardSize, defineCard } from '../cardSizes';
import { CardFace, STENCIL_DRAW, StencilFace, stencilCanOpen, stencilView } from './StencilFace';
import { STENCIL_KINDS } from './stencilTypes';
import type { ActionsModel } from './stencilTypes';

const CARD = defineCard({
  key: 'waiting',
  title: 'Waiting on you',
  page: 'grants',
  group: 'grants',
  hasSummaryFace: true,
  size: { min: cardSize(1, 1), max: cardSize(2, 2) },
});

const STILL: CardSlot['controls'] = {
  arranging: false,
  busy: null,
  handle: null,
  onNextSize: null,
  onCornerDown: null,
};

function slot(change: Partial<CardSlot> = {}): CardSlot {
  const size = { colSpan: 2, rowSpan: 2 };
  return {
    card: CARD,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass: 'large',
    lifted: false,
    controls: STILL,
    ...change,
  };
}

const MODEL: ActionsModel = {
  total: 2,
  unit: 'waiting on you',
  items: [
    { id: 'grant-7', title: 'Approve the spring report' },
    { id: 'grant-9', title: 'Sign the award letter' },
  ],
  zeroLine: 'Nothing is waiting on you.',
};

const BASE = {
  card: CARD,
  icon: Inbox,
  popup: { size: 'lg' as const },
  useCardState: () => ({ status: 'ready' as const }),
  expanded: {
    kind: 'dossier-split' as const,
    useModel: () => ({
      listTitle: 'Waiting',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};

describe('StencilFace', () => {
  it('has a component for every stencil', () => {
    expect(Object.keys(STENCIL_DRAW).sort()).toEqual([...STENCIL_KINDS].sort());
  });

  it("tells the model hook the card's size and how much this person sees", () => {
    const useModel = vi.fn(() => MODEL);
    render(
      <StencilFace
        stencil={{ kind: 'actions', useModel }}
        slot={slot({ visibility: 'summary' })}
        icon={Inbox}
        open={vi.fn()}
      />,
    );
    expect(useModel).toHaveBeenCalledWith({
      size: { colSpan: 2, rowSpan: 2 },
      sizeClass: 'large',
      visibility: 'summary',
    });
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
  });

  it("opens the card's pop-up at a row's item", () => {
    const open = vi.fn();
    render(
      <StencilFace
        stencil={{ kind: 'actions', useModel: () => MODEL }}
        slot={slot()}
        icon={Inbox}
        open={open}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Sign the award letter/ }));
    expect(open).toHaveBeenCalledWith({ item: 'grant-9' });
  });

  it('draws rows still while arranging and on the copy that follows the pointer', () => {
    const stencil = { kind: 'actions' as const, useModel: () => MODEL };
    const arranging = slot({ controls: { ...STILL, arranging: true } });
    const { rerender } = render(
      <StencilFace stencil={stencil} slot={arranging} icon={Inbox} open={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    rerender(
      <StencilFace stencil={stencil} slot={slot({ lifted: true })} icon={Inbox} open={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Approve the spring report')).toBeInTheDocument();
  });

  it("tells the model hook it is on a phone's screen, and when the screen turns", () => {
    const changes = new Set<() => void>();
    let matches = true;
    const query = vi.fn((media: string) => ({
      media,
      get matches() {
        return matches;
      },
      addEventListener: (_type: string, change: () => void) => changes.add(change),
      removeEventListener: (_type: string, change: () => void) => changes.delete(change),
    }));
    vi.stubGlobal('matchMedia', query);
    try {
      const useModel = vi.fn(() => MODEL);
      render(
        <StencilFace
          stencil={{ kind: 'actions', useModel }}
          slot={slot()}
          icon={Inbox}
          open={vi.fn()}
        />,
      );
      expect(query).toHaveBeenCalledWith('(max-width: 639px)');
      expect(useModel).toHaveBeenLastCalledWith(expect.objectContaining({ phone: true }));
      matches = false;
      act(() => changes.forEach((change) => change()));
      expect(useModel).toHaveBeenLastCalledWith(expect.not.objectContaining({ phone: true }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads the view and whether rows can open from the slot', () => {
    expect(stencilView(slot({ visibility: 'full' })).visibility).toBe('full');
    expect(stencilView(slot(), false, true).phone).toBe(true);
    expect(stencilCanOpen(slot())).toBe(true);
    expect(stencilCanOpen(slot({ lifted: true }))).toBe(false);
    expect(stencilCanOpen(slot({ controls: { ...STILL, arranging: true } }))).toBe(false);
  });
});

describe('CardFace', () => {
  it('draws a card that declares a stencil from its model', () => {
    const module: CardModule = { ...BASE, stencil: { kind: 'actions', useModel: () => MODEL } };
    render(<CardFace module={module} slot={slot()} open={vi.fn()} />);
    expect(screen.getByRole('list', { name: '2 waiting on you' })).toBeInTheDocument();
  });

  it('gives a stale one-row face its count alone, under the stale line', () => {
    const useModel = vi.fn(() => MODEL);
    const module: CardModule = { ...BASE, stencil: { kind: 'actions', useModel } };
    const one = { colSpan: 1, rowSpan: 1 };
    const { container } = render(
      <CardFace
        module={module}
        slot={slot({ size: one, savedSize: one, sizeClass: '1x1' })}
        open={vi.fn()}
        stale
      />,
    );
    expect(useModel).toHaveBeenCalledWith(expect.objectContaining({ stale: true }));
    expect(container.querySelector('[data-tight="true"]')).not.toBeNull();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
