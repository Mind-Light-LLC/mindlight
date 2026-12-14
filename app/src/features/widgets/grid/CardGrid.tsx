/**
 * The grid a card page is drawn on (spec.md, "The grid"). Columns come from the grid's
 * own width, rows are 172px with a 14px gap, and cards flow in saved order, packed
 * densely. A card is moved by its title: with the pointer, with touch in Arrange mode,
 * or with the keyboard (Space or Enter picks it up, an arrow key moves it one place,
 * Space or Enter drops it, Escape puts it back). In Arrange mode the whole card is the
 * handle (`CardFrame`). The other cards make room as it goes and `framer-motion`
 * animates them. A move or a resize is one change: `onLayoutChange` is called once, when
 * it is finished. Cards go both ways between the page and the gallery: a gallery tile
 * dragged onto the grid joins it under the pointer (the tile's drag id names the card,
 * see `galleryDragId`), and a card dropped on the tray (`TRAY_DROP_ID`) or sent off by
 * its remove control goes back to the gallery.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { DndContext, DragOverlay, useSensor, useSensors } from '@dnd-kit/core';
import { KeyboardSensor, MouseSensor, TouchSensor } from '@dnd-kit/core';
import type { Translate, UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { useReducedMotion } from 'framer-motion';
import { zIndex } from '@styles/tokens';
import type { CardSlot } from './CardFrame';
import { addCard, removeCard, reorderCard, resizeCard } from './cardLayout';
import { clampCardSize, nextPresetSize } from './cardSizes';
import { shownCards } from './cardVisibility';
import type { CardViewer, ShownCard } from './cardVisibility';
import { GridCell, slotFor } from './GridCell';
import type { Gesture } from './GridCell';
import { galleryKeyOf, startCornerDrag, trayFirst, useGridColumns } from './gridHooks';
import { TRAY_DROP_ID, useCornerStretch } from './gridHooks';
import { cardBox } from './gridMetrics';
import type { CardCatalog, CardLayout } from './gridTypes';
import { useWorkspaceScale, workspaceScaleCssVars } from './workspaceScale';
import styles from './cardGrid.module.css';

export interface CardGridProps {
  /** What the grid is called aloud, for example "Finances cards". */
  label: string;
  /** The page's whole layout, from `mergeLayout`: every card, whoever is looking. */
  layout: CardLayout;
  catalog: CardCatalog;
  /** Who is looking. A card hidden from them is not drawn (access.md). */
  viewer: CardViewer;
  /**
   * Called once when a move or a resize is finished, with the whole new layout. The
   * grid draws the layout it is given, so show the new one at once and save it behind.
   */
  onLayoutChange: (layout: CardLayout) => void;
  /** Draws one card: a `CardFrame` with the card's own face inside. */
  renderCard: (slot: CardSlot) => ReactNode;
  /** Arrange mode: corners and a remove control stay on show, the whole card is the handle and touch can drag. */
  arranging?: boolean;
  /**
   * The gallery, drawn inside the grid's drag context so cards can be dragged between it
   * and the grid (`CardGallery`, or the tray). Left out, the grid has no gallery of its own.
   */
  gallery?: ReactNode;
  /** Drawn in place of the cards while the page shows this person none. */
  empty?: ReactNode;
}

const MOUSE = { activationConstraint: { distance: 6 } };
const TOUCH = { activationConstraint: { delay: 200, tolerance: 8 } };
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
/** A trade with the card still under the pointer is tried again once the pointer has gone this far. */
const TRY_EVERY = 12;
const mute = () => undefined;
/** The grid speaks for itself, in card names and places, so dnd kit's own words are off. */
const ANNOUNCEMENTS = { onDragStart: mute, onDragOver: mute, onDragEnd: mute, onDragCancel: mute };
const INSTRUCTIONS = {
  draggable:
    'To move this card, press Space or Enter, use the arrow keys, then press Space or Enter again. Press Escape to put it back.',
};
/** Cards reflow by changing place, so dnd kit never shifts one aside itself. */
const noShift = () => null;
/** The copy that follows the pointer is drawn with nothing wired. */
const STILL = { busy: null, handle: null, onNextSize: null, onCornerDown: null } as const;

/** How far the dragged card's place in the grid is from the copy of it under the pointer. */
function placeGap(grid: HTMLElement | null, copy: HTMLElement | null): number {
  const ghost = grid?.querySelector<HTMLElement>('[data-ghost]');
  if (!grid || !ghost || !copy) return 0;
  const from = grid.getBoundingClientRect();
  const to = copy.getBoundingClientRect();
  return Math.hypot(from.left + ghost.offsetLeft - to.left, from.top + ghost.offsetTop - to.top);
}

export function CardGrid(props: CardGridProps) {
  const { label, layout, catalog, viewer, onLayoutChange, renderCard } = props;
  const { arranging = false, gallery, empty } = props;
  const gridRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const columns = useGridColumns(gridRef);
  const wsScale = useWorkspaceScale();
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    if (typeof document === 'undefined' || !wsScale.active) return undefined;
    const root = document.documentElement;
    const vars = workspaceScaleCssVars(wsScale) as Record<string, string>;
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    return undefined;
  }, [wsScale]);
  const stretch = useCornerStretch(gridRef, Boolean(reduceMotion));
  const draftRef = useRef<CardLayout | null>(null);
  const lastTry = useRef<(Translate & { under: UniqueIdentifier }) | null>(null);
  const trial = useRef<{ back: CardLayout; gap: number } | null>(null);
  const [draft, setDraftState] = useState<CardLayout | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [said, say] = useState('');

  const setDraft = (next: CardLayout | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  /** Ends a move or a resize: the draft becomes the layout, or is dropped. */
  const finish = (keep: boolean) => {
    const next = draftRef.current;
    trial.current = null;
    lastTry.current = null;
    setDraft(null);
    setGesture(null);
    if (keep && next && JSON.stringify(next) !== JSON.stringify(layout)) onLayoutChange(next);
  };
  const title = (key: string) => catalog.get(key)?.title ?? 'This card';
  const placeOf = (key: string, page: CardLayout) => {
    const cards = shownCards(page, catalog, viewer);
    return `place ${cards.findIndex((entry) => entry.item.key === key) + 1} of ${cards.length}`;
  };
  /** An arrow key moves the card the keyboard holds one place along the page's order. */
  const step = (event: KeyboardEvent, key: string) => {
    const by = STEPS[event.code];
    if (!by) return;
    event.preventDefault();
    const page = draftRef.current ?? layout;
    const cards = shownCards(page, catalog, viewer);
    const to = cards[cards.findIndex((entry) => entry.item.key === key) + by];
    if (!to) return;
    const next = reorderCard(page, key, to.item.key);
    setDraft(next);
    say(`${title(key)}, ${placeOf(key, next)}.`);
  };
  const nextSize = ({ item, card }: ShownCard) => {
    const size = nextPresetSize(card, item, columns);
    const next = resizeCard(layout, item.key, size, catalog);
    if (next === layout) return;
    say(`${card.title} is now ${size.colSpan} by ${size.rowSpan}.`);
    onLayoutChange(next);
  };
  const remove = ({ item, card }: ShownCard) => {
    const next = removeCard(layout, item.key);
    if (next === layout) return;
    say(`${card.title} is off the page and back in the gallery.`);
    onLayoutChange(next);
  };
  // A pull on the corner stretches a copy of the card with the pointer, while the card's
  // place in the grid steps between the few sizes it can take. Let go, the copy lands there.
  const cornerDown = ({ item, card }: ShownCard, event: PointerEvent<HTMLElement>) => {
    const grid = gridRef.current;
    const cell = event.currentTarget.closest<HTMLElement>('[role="listitem"]');
    if (!grid || !cell) return;
    const began = startCornerDrag(event, {
      box: {
        width: grid.clientWidth,
        columns,
        rowHeight: wsScale.rowHeight,
        gap: wsScale.gap,
      },
      size: item,
      card,
      onStretch: (box) => stretch.grow(item.key, cell, box),
      onSize: (size) => setDraft(resizeCard(layout, item.key, size, catalog)),
      onEnd: (keep) => {
        stretch.land();
        finish(keep);
      },
    });
    if (began) setGesture({ key: item.key, by: 'corner' });
  };

  // A trade under the pointer is kept only when it brings the card's place nearer the
  // copy being dragged. In a dense grid a trade can send a card further away, and
  // undoing it here, before anything is painted, is what keeps the cards from flapping.
  useLayoutEffect(() => {
    const tried = trial.current;
    trial.current = null;
    if (!tried || placeGap(gridRef.current, copyRef.current) < tried.gap) return;
    draftRef.current = tried.back;
    setDraftState(tried.back);
  }, [draft]);

  const keys = useSensor(KeyboardSensor, {
    coordinateGetter: (event, { active }) => step(event, String(active)),
  });
  const sensors = useSensors(useSensor(MouseSensor, MOUSE), useSensor(TouchSensor, TOUCH), keys);
  const shown = shownCards(draft ?? layout, catalog, viewer);
  // While a card is moved the cards keep their places in the DOM and only their `order`
  // changes, so nothing is remounted and focus stays on the card being moved.
  const settled = new Map(layout.map((item) => [item.key, item.order]));
  const cells = shown
    .map((entry, order) => ({ entry, order }))
    .sort((a, b) => (settled.get(a.entry.item.key) ?? 0) - (settled.get(b.entry.item.key) ?? 0));
  const lifted =
    gesture?.by === 'pointer' ? shown.find((entry) => entry.item.key === gesture.key) : undefined;
  const now = stretch.stretch;
  const pulled = now ? shown.find((entry) => entry.item.key === now.key) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={trayFirst}
      accessibility={{ announcements: ANNOUNCEMENTS, screenReaderInstructions: INSTRUCTIONS }}
      onDragStart={({ active, activatorEvent }) => {
        const added = galleryKeyOf(active.id);
        const key = added ?? String(active.id);
        // A gallery tile joins the page as it is picked up, after the others, and moves
        // under the pointer from there like any card. Its copy grows to the room the
        // card will take. Dropped back on the tray, or cancelled, it returns.
        const joined = added ? addCard(layout, added, catalog) : null;
        const item = joined?.find((entry) => entry.key === key);
        const card = catalog.get(key);
        const box = {
          width: gridRef.current?.clientWidth ?? 0,
          columns,
          rowHeight: wsScale.rowHeight,
          gap: wsScale.gap,
        };
        if (joined) setDraft(joined);
        setGesture({
          key,
          by: activatorEvent.type === 'keydown' ? 'keyboard' : 'pointer',
          landing: item && card ? cardBox(clampCardSize(item, card, columns), box) : undefined,
        });
        say(
          added
            ? `Picked up ${title(key)} from the gallery.`
            : `Picked up ${title(key)}, ${placeOf(key, layout)}.`,
        );
      }}
      onDragMove={({ active, collisions, delta }) => {
        const key = galleryKeyOf(active.id) ?? String(active.id);
        const under = collisions?.[0]?.id ?? key;
        const last = lastTry.current;
        // Over the tray nothing trades places: the card is on its way off the page.
        if (under === key || under === TRAY_DROP_ID) return;
        if (last?.under === under && Math.hypot(delta.x - last.x, delta.y - last.y) < TRY_EVERY)
          return;
        lastTry.current = { under, ...delta };
        const page = draftRef.current ?? layout;
        trial.current = { back: page, gap: placeGap(gridRef.current, copyRef.current) };
        setDraft(reorderCard(page, key, String(under)));
      }}
      onDragEnd={({ active, over }) => {
        const added = galleryKeyOf(active.id);
        const key = added ?? String(active.id);
        if (over?.id === TRAY_DROP_ID) {
          // Dropped on the tray: a tile goes back where it came from, a card leaves the page.
          const leaving = added ? undefined : shown.find((entry) => entry.item.key === key);
          finish(false);
          if (leaving) remove(leaving);
          else say(`${title(key)} is back in the gallery.`);
          return;
        }
        say(`Dropped ${title(key)}, ${placeOf(key, draftRef.current ?? layout)}.`);
        finish(true);
      }}
      onDragCancel={({ active }) => {
        const key = galleryKeyOf(active.id) ?? String(active.id);
        say(
          galleryKeyOf(active.id)
            ? `${title(key)} is back in the gallery.`
            : `${title(key)} is back where it was.`,
        );
        finish(false);
      }}
    >
      {shown.length === 0 ? empty : null}
      <SortableContext items={shown.map((entry) => entry.item.key)} strategy={noShift}>
        <div
          ref={gridRef}
          role="list"
          aria-label={label}
          className={styles.grid}
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridAutoRows: wsScale.rowHeight,
            gap: wsScale.gap,
          }}
        >
          {cells.map(({ entry, order }) => (
            <GridCell
              key={entry.item.key}
              entry={entry}
              order={order}
              columns={columns}
              gesture={gesture}
              stretched={stretch.stretch?.key === entry.item.key}
              controls={{
                arranging,
                onNextSize: entry.card.fixed ? null : () => nextSize(entry),
                onCornerDown: entry.card.fixed ? null : (event) => cornerDown(entry, event),
                onRemove: () => remove(entry),
              }}
              renderCard={renderCard}
            />
          ))}
          {now && pulled ? (
            <div
              ref={stretch.copy}
              className={styles.stretch}
              aria-hidden="true"
              data-card={now.key}
              data-settling={now.settling || undefined}
              style={{ left: now.left, top: now.top, width: now.width, height: now.height }}
            >
              {renderCard({ ...slotFor(pulled, columns, { ...STILL, arranging }), lifted: true })}
            </div>
          ) : null}
        </div>
      </SortableContext>
      {gallery}
      <DragOverlay dropAnimation={reduceMotion ? null : undefined} zIndex={zIndex.sticky}>
        {lifted ? (
          <div ref={copyRef} className={styles.lifted} aria-hidden="true" style={gesture?.landing}>
            {renderCard({ ...slotFor(lifted, columns, { ...STILL, arranging }), lifted: true })}
          </div>
        ) : null}
      </DragOverlay>
      <p className="sr-only" aria-live="assertive">
        {said}
      </p>
    </DndContext>
  );
}
