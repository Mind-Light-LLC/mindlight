/**
 * What the grid takes from the page around it: how many columns fit, how far the pointer
 * has pulled a card's corner, and where the tray sits at the foot of the workspace
 * (spec.md, "The grid").
 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { pointerWithin } from '@dnd-kit/core';
import type { CollisionDetection } from '@dnd-kit/core';
import { sameSize } from './cardSizes';
import { columnCount, nearestPreset, stretchBox } from './gridMetrics';
import type { CardBox, CardSizes, GridBox } from './gridMetrics';
import type { CardSize } from './gridTypes';

const GALLERY_PREFIX = 'gallery:';

/** The drop id of the tray. A card key cannot hold a colon, so no card can share it. */
export const TRAY_DROP_ID = 'tray:drop';

/**
 * What the pointer is over while a card is dragged. The tray floats over the foot of
 * the grid, so a pointer inside it is over the tray, not over whichever card happens to
 * sit underneath.
 */
export const trayFirst: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const tray = hits.find((hit) => hit.id === TRAY_DROP_ID);
  return tray ? [tray] : hits;
};

/** The drag id of a gallery tile, so the grid can tell a card being added from one being moved. */
export function galleryDragId(key: string): string {
  return `${GALLERY_PREFIX}${key}`;
}

/** The card key behind a gallery tile's drag id, or null for a card already on the page. */
export function galleryKeyOf(id: string | number): string | null {
  const text = String(id);
  return text.startsWith(GALLERY_PREFIX) ? text.slice(GALLERY_PREFIX.length) : null;
}

/**
 * The grid's column count, from its own width and not the window's, so the grid is
 * right in a narrow pane too. It changes only when a column is gained or lost.
 */
export function useGridColumns(grid: RefObject<HTMLElement>): number {
  const [columns, setColumns] = useState(1);
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return undefined;
    const measure = () => setColumns(columnCount(element.clientWidth));
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [grid]);
  return columns;
}

export interface CornerDrag {
  /** The grid the card sits in, measured when the corner is pressed. */
  box: GridBox;
  /** The card's saved size, its limits and the few sizes it can take. */
  size: CardSize;
  card: CardSizes;
  /** Called as the corner is pulled, with the box the card is stretched to. */
  onStretch: (box: CardBox) => void;
  /** Called each time the stretched box comes nearest a different one of the card's sizes. */
  onSize: (size: CardSize) => void;
  /** Called once when the drag is over: true when the pointer was let go, false when the drag was cancelled. */
  onEnd: (keep: boolean) => void;
}

/** A pointer that has gone this far from where it went down is dragging, not pressing. */
const PRESS_SLOP = 4;

/**
 * Stops the click a browser sends to the corner when a drag ends on it. The corner is
 * also a button (a press steps the card to its next size), and the end of a drag is not
 * a press. The listener is taken off again at once, so a later press is never lost.
 */
function swallowNextClick(corner: HTMLElement): void {
  const swallow = (click: Event) => {
    click.stopPropagation();
    click.preventDefault();
  };
  corner.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => corner.removeEventListener('click', swallow, { capture: true }), 0);
}

/**
 * Follows a drag that began on a card's corner. The card stretches with the pointer
 * (`stretchBox`), and the size it will land on is the nearest of the few the card can
 * take (`nearestPreset`). Returns false when the press was not the main button, so
 * nothing began.
 */
export function startCornerDrag(event: ReactPointerEvent<HTMLElement>, drag: CornerDrag): boolean {
  if (event.button !== 0) return false;
  event.preventDefault();
  event.stopPropagation();
  const corner = event.currentTarget;
  const origin = { x: event.clientX, y: event.clientY };
  let last = drag.size;
  let dragged = false;
  const move = (moved: PointerEvent) => {
    const travel = { dx: moved.clientX - origin.x, dy: moved.clientY - origin.y };
    // A press shifts a pixel or two. Until the pointer has set off, nothing stretches.
    if (!dragged && Math.hypot(travel.dx, travel.dy) <= PRESS_SLOP) return;
    dragged = true;
    const pulled = stretchBox(drag.size, travel, drag.box, drag.card);
    drag.onStretch(pulled);
    const size = nearestPreset(pulled, drag.size, drag.card, drag.box);
    if (sameSize(size, last)) return;
    last = size;
    drag.onSize(size);
  };
  const end = (ended: PointerEvent) => {
    corner.removeEventListener('pointermove', move);
    corner.removeEventListener('pointerup', end);
    corner.removeEventListener('pointercancel', end);
    if (dragged) swallowNextClick(corner);
    drag.onEnd(ended.type === 'pointerup');
  };
  // Capture keeps the moves coming to the corner once the pointer has left it.
  corner.setPointerCapture?.(event.pointerId);
  corner.addEventListener('pointermove', move);
  corner.addEventListener('pointerup', end);
  corner.addEventListener('pointercancel', end);
  return true;
}

/** A card being stretched by its corner: which card, and where its copy sits on the grid. */
export interface Stretch extends CardBox {
  key: string;
  left: number;
  top: number;
  /** The corner has been let go, and the copy is gliding onto the card's place. */
  settling: boolean;
}

/** How long the copy takes to glide onto the card's place once the corner is let go. */
const SETTLE_MS = 220;

/**
 * The copy of a card that follows a pull on its corner (spec.md, "The grid"). It is drawn
 * over the grid at the box the pointer has stretched the card to, so a resize is one
 * smooth pull and not a jump from size to size, while the card's own place in the grid
 * (the cell marked `data-ghost`) steps between the sizes it can take. The box is written
 * straight to the copy on each move, so the grid is not drawn again for every pixel:
 * React hears only when the copy appears, lands and goes. On `land` it glides onto the
 * card's place and gives way to the card. `still` skips the glide (reduced motion).
 */
export function useCornerStretch(grid: RefObject<HTMLElement>, still: boolean) {
  const copy = useRef<HTMLDivElement>(null);
  const [stretch, setStretch] = useState<Stretch | null>(null);
  const settling = stretch?.settling === true;

  useLayoutEffect(() => {
    if (!settling) return undefined;
    const element = copy.current;
    const place = grid.current?.querySelector<HTMLElement>('[data-ghost]');
    if (element && place) {
      element.style.left = `${place.offsetLeft}px`;
      element.style.top = `${place.offsetTop}px`;
      element.style.width = `${place.offsetWidth}px`;
      element.style.height = `${place.offsetHeight}px`;
    }
    const done = setTimeout(() => setStretch(null), still ? 0 : SETTLE_MS);
    return () => clearTimeout(done);
  }, [settling, grid, still]);

  // The copy stops at the grid's right edge, so a card pulled wide near that edge never
  // spills past the page. Its place can still take the wider size, on the row below.
  const fit = (width: number, left: number) =>
    Math.min(width, Math.max(0, (grid.current?.clientWidth ?? width + left) - left));

  return {
    stretch,
    copy,
    /** Stretches the copy of the card in `cell` to `box`, drawing it first if it is not up yet. */
    grow: (key: string, cell: HTMLElement, box: CardBox) => {
      const element = copy.current;
      // No copy of this card yet, or the last pull's copy is still landing: start afresh.
      if (element?.dataset.card !== key || element.dataset.settling) {
        const left = cell.offsetLeft;
        const width = fit(box.width, left);
        setStretch({ key, left, top: cell.offsetTop, width, height: box.height, settling: false });
        return;
      }
      element.style.width = `${fit(box.width, element.offsetLeft)}px`;
      element.style.height = `${box.height}px`;
    },
    /** The corner was let go: the copy glides onto the card's place, then goes. */
    land: () => setStretch((now) => (now ? { ...now, settling: true } : null)),
  };
}

/** Set on the document while something holds the foot of the workspace. */
const FOOT_ATTRIBUTE = 'data-ml-foot-claimed';
let footClaims = 0;

/**
 * Says the foot of the workspace is taken (the tray sits there in Arrange mode), so the
 * chrome that floats over it steps down: the Phil bar reads the attribute in
 * `pillBar.module.css`. Returns the release, which is safe to call twice. The attribute
 * goes once every claim has been given back.
 */
export function claimWorkspaceFoot(): () => void {
  const root = document.documentElement;
  footClaims += 1;
  root.setAttribute(FOOT_ATTRIBUTE, 'true');
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    footClaims -= 1;
    if (footClaims === 0) root.removeAttribute(FOOT_ATTRIBUTE);
  };
}

/** The widest the tray grows. Narrower pages give it the width of their cards. */
const TRAY_MAX_WIDTH = 1120;
const px = (value: string): number => Number.parseFloat(value) || 0;

/**
 * Where the tray sits so it is centred on the card page and not on the window. The page
 * starts after the rail, so the two centres differ by half the rail's width, and a tray
 * centred on the window slides under the rail. Read from the box the page's cards sit
 * in, and again when that box or the window changes. Undefined until the page has a
 * width, so the stylesheet's own centring holds until then.
 */
export function useFootPlacement(anchor: RefObject<HTMLElement>): CSSProperties | undefined {
  const [box, setBox] = useState<{ center: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const element = anchor.current;
    if (!element) return undefined;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const left = px(style.paddingLeft);
      const inner = rect.width - left - px(style.paddingRight);
      if (!(inner > 0)) return;
      const center = Math.round(rect.left + left + inner / 2);
      const width = Math.round(Math.min(TRAY_MAX_WIDTH, inner));
      setBox((last) =>
        last?.center === center && last.width === width ? last : { center, width },
      );
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [anchor]);
  if (!box) return undefined;
  return { '--tray-center': `${box.center}px`, '--tray-width': `${box.width}px` } as CSSProperties;
}
