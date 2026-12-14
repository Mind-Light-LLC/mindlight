/**
 * Grid measures: how many columns a grid has at a width, the box a card takes in it,
 * and how a pull on a card's corner stretches the card and then lands on one of the
 * few sizes the card can take (spec.md, "The grid").
 */
import { clampCardSize, sameSize } from './cardSizes';
import type { CardLimits } from './cardSizes';
import { GRID_GAP, GRID_ROW_HEIGHT } from './gridTypes';
import type { CardDefinition, CardSize } from './gridTypes';

/**
 * Column counts by the grid's own width in pixels, widest first. Narrower is one column.
 * The steps measure the grid, not the viewport, so they are not on the scale in
 * src/styles/breakpoints.ts (spec.md, "The grid"). `fromWidth` is where a step starts,
 * not a min-width set on anything.
 */
const COLUMN_STEPS = [
  { fromWidth: 1580, columns: 5 },
  { fromWidth: 940, columns: 4 },
  { fromWidth: 700, columns: 3 },
  { fromWidth: 460, columns: 2 },
] as const;

/** How many columns a grid this wide has: 5 from 1580px, 4 from 940px, 3 from 700px, 2 from 460px, else 1. */
export function columnCount(gridWidth: number): number {
  return COLUMN_STEPS.find((step) => gridWidth >= step.fromWidth)?.columns ?? 1;
}

/** The width of one column, in pixels, in a grid this wide with this many columns. */
export function columnWidth(gridWidth: number, columns: number, gap = GRID_GAP): number {
  const count = Number.isFinite(columns) ? Math.max(1, Math.round(columns)) : 1;
  const width = Number.isFinite(gridWidth) ? gridWidth : 0;
  return Math.max(0, (width - gap * (count - 1)) / count);
}

/** The grid a card sits in: its own width in pixels, its column count, and optional fluid row/gap sizes. */
export interface GridBox {
  width: number;
  columns: number;
  rowHeight?: number;
  gap?: number;
}

/** A card's box, in pixels. */
export interface CardBox {
  width: number;
  height: number;
}

/** What a resize needs of a card: its limits, and the few sizes it is drawn for. */
export type CardSizes = CardLimits & Pick<CardDefinition, 'presets'>;

/** The room a card of this size takes in the grid, in pixels: its cells and the gaps between them. */
export function cardBox(size: CardSize, grid: GridBox): CardBox {
  const gapPx = grid.gap ?? GRID_GAP;
  const rowPx = grid.rowHeight ?? GRID_ROW_HEIGHT;
  const column = columnWidth(grid.width, grid.columns, gapPx);
  return {
    width: size.colSpan * column + (size.colSpan - 1) * gapPx,
    height: size.rowSpan * rowPx + (size.rowSpan - 1) * gapPx,
  };
}

const between = (value: number, low: number, high: number): number =>
  Math.min(Math.max(Number.isFinite(value) ? value : low, low), high);

/**
 * The box a pull on the corner has stretched a card to: the box it is drawn at plus the
 * pointer's travel since the pull began, kept between the card's smallest and largest
 * box on this grid. It follows the pointer pixel for pixel, which is what makes a resize
 * one smooth pull. `nearestPreset` says where the card lands.
 */
export function stretchBox(
  start: CardSize,
  delta: { dx: number; dy: number },
  grid: GridBox,
  card: CardLimits,
): CardBox {
  const drawn = cardBox(clampCardSize(start, card, grid.columns), grid);
  const least = cardBox(clampCardSize(card.minSize, card, grid.columns), grid);
  const most = cardBox(clampCardSize(card.maxSize, card, grid.columns), grid);
  const dx = Number.isFinite(delta.dx) ? delta.dx : 0;
  const dy = Number.isFinite(delta.dy) ? delta.dy : 0;
  return {
    width: between(drawn.width + dx, least.width, most.width),
    height: between(drawn.height + dy, least.height, most.height),
  };
}

/**
 * Where a stretched card lands: the one of its sizes whose box on this grid is nearest
 * the box it was pulled to, counted in cells each way. A card has only a few sizes, so
 * a resize always ends on one of them and never in between. Sizes that draw the same on
 * a narrow grid are one choice, and the one nearest the size the card is saved at stands
 * for them, so a wide card made shorter on a phone is still wide on a desk. Landing
 * where the card is already drawn returns the size it was given, so the caller can skip
 * the save.
 */
export function nearestPreset(
  box: CardBox,
  start: CardSize,
  card: CardSizes,
  grid: GridBox,
): CardSize {
  const gapPx = grid.gap ?? GRID_GAP;
  const rowPx = grid.rowHeight ?? GRID_ROW_HEIGHT;
  const across = columnWidth(grid.width, grid.columns, gapPx) + gapPx;
  const down = rowPx + gapPx;
  const drawnAt = (size: CardSize) => clampCardSize(size, card, grid.columns);
  const gap = (size: CardSize) => {
    const at = cardBox(drawnAt(size), grid);
    return Math.hypot((at.width - box.width) / across, (at.height - box.height) / down);
  };
  const nearest = card.presets.reduce<CardSize | null>(
    (best, preset) => (best && gap(best) <= gap(preset) ? best : preset),
    null,
  );
  if (!nearest || !Number.isFinite(gap(nearest))) return start;
  const landing = drawnAt(nearest);
  if (sameSize(landing, drawnAt(start))) return start;
  const far = (size: CardSize) =>
    Math.abs(size.colSpan - start.colSpan) + Math.abs(size.rowSpan - start.rowSpan);
  return card.presets
    .filter((preset) => sameSize(drawnAt(preset), landing))
    .reduce((keep, preset) => (far(preset) < far(keep) ? preset : keep), nearest);
}
