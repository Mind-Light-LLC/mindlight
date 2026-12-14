/**
 * One card's place in the grid (spec.md, "The grid"): the cell a card is drawn in, wired
 * to dnd kit so the card can be picked up, and moved by `framer-motion` when the cards
 * around it make room. `CardGrid` draws one for each card on the page.
 */
import { useLayoutEffect } from 'react';
import type { ReactNode } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { motion } from 'framer-motion';
import type { CardControls, CardSlot } from './CardFrame';
import { clampCardSize, sizeClass } from './cardSizes';
import type { ShownCard } from './cardVisibility';
import styles from './cardGrid.module.css';

/** The one thing being done to the grid: a card moved by pointer or keyboard, or a corner dragged. */
export interface Gesture {
  key: string;
  by: 'pointer' | 'keyboard' | 'corner';
  /** For a tile from the gallery: the room its card takes on the grid, which its copy is drawn at. */
  landing?: { width: number; height: number };
}

const REFLOW = { layout: { type: 'spring', stiffness: 420, damping: 36 } } as const;

/** The slot a card is drawn with on this grid: its saved size, the size it fits at, and its wiring. */
export function slotFor(shown: ShownCard, columns: number, controls: CardControls): CardSlot {
  const { item, card, visibility } = shown;
  const size = clampCardSize(item, card, columns);
  const savedSize = { colSpan: item.colSpan, rowSpan: item.rowSpan };
  return { card, visibility, savedSize, size, sizeClass: sizeClass(size), lifted: false, controls };
}

interface GridCellProps {
  entry: ShownCard;
  /** The card's place in the flow, which is not always its place in the DOM. */
  order: number;
  columns: number;
  gesture: Gesture | null;
  /** A copy of the card is being stretched by its corner, so this is the place it will land. */
  stretched: boolean;
  controls: Pick<CardControls, 'arranging' | 'onNextSize' | 'onCornerDown' | 'onRemove'>;
  renderCard: (slot: CardSlot) => ReactNode;
}

export function GridCell(props: GridCellProps) {
  const { entry, order, columns, gesture, stretched, controls, renderCard } = props;
  const key = entry.item.key;
  const sortable = useSortable({ id: key, attributes: { roleDescription: 'movable card' } });
  const { node } = sortable;
  const mine = gesture?.key === key ? gesture.by : null;
  // Touch moves a card in Arrange mode only, so a swipe on a title still scrolls the page.
  const { onTouchStart: _touch, ...withoutTouch } = sortable.listeners ?? {};
  const slot = slotFor(entry, columns, {
    ...controls,
    busy: mine === 'keyboard' ? 'moving' : mine === 'corner' ? 'resizing' : null,
    handle: {
      ref: sortable.setActivatorNodeRef,
      attributes: sortable.attributes,
      listeners: controls.arranging ? sortable.listeners : withoutTouch,
    },
  });
  // The keyboard moves a card without moving focus, so the page has to follow the card.
  useLayoutEffect(() => {
    if (mine === 'keyboard') node.current?.scrollIntoView?.({ block: 'nearest' });
  }, [mine, order, node]);
  const activeReflow = Boolean(controls.arranging || gesture !== null);
  return (
    <motion.div
      ref={sortable.setNodeRef}
      layout={activeReflow ? 'position' : false}
      transition={activeReflow ? REFLOW : undefined}
      role="listitem"
      className={styles.cell}
      data-ghost={mine === 'pointer' || stretched || undefined}
      style={{
        order,
        gridColumn: `span ${slot.size.colSpan}`,
        gridRow: `span ${slot.size.rowSpan}`,
      }}
    >
      {renderCard(slot)}
    </motion.div>
  );
}
