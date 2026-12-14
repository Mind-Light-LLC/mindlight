/**
 * Card sizes: the limits a card allows, the sizes its size button cycles, and the size
 * class its face draws at (spec.md, "The card"; pages.md names each card's sizes).
 */
import type { CardAccessPolicy } from './cardAccessPolicy';
import { CARD_GROUPS, CARD_KEY_PATTERN, GRID_MAX_COLUMNS } from './gridTypes';
import type { CardDefinition, CardGroup, CardPage, CardSize, CardSizeClass } from './gridTypes';

/** The smallest and largest size a card allows. */
export type CardLimits = Pick<CardDefinition, 'minSize' | 'maxSize'>;

const span = (value: number): number =>
  Number.isFinite(value) ? Math.max(1, Math.round(value)) : 1;

/** A size in whole cells, columns then rows: `cardSize(2, 1)` is wide. */
export function cardSize(colSpan: number, rowSpan: number): CardSize {
  return { colSpan: span(colSpan), rowSpan: span(rowSpan) };
}

export function sameSize(a: CardSize, b: CardSize): boolean {
  return a.colSpan === b.colSpan && a.rowSpan === b.rowSpan;
}

/** The size class a face draws at: 1x1, wide (one row), tall (one column) or large. */
export function sizeClass(size: CardSize): CardSizeClass {
  const wide = size.colSpan > 1;
  const tall = size.rowSpan > 1;
  if (wide && tall) return 'large';
  if (wide) return 'wide';
  return tall ? 'tall' : '1x1';
}

/**
 * Keeps a size inside a card's limits, then inside the grid's columns. The grid wins
 * over a card's smallest size, so no card is ever wider than the grid it sits in, and
 * rows are never cut. Given the page's column count, this is the size a card is drawn
 * at; the saved size is left alone, so the width comes back when the grid widens.
 */
export function clampCardSize(
  size: CardSize,
  card: CardLimits,
  columns: number = GRID_MAX_COLUMNS,
): CardSize {
  const widest = Math.min(card.maxSize.colSpan, span(columns));
  return {
    colSpan: Math.min(Math.max(span(size.colSpan), card.minSize.colSpan), widest),
    rowSpan: Math.min(Math.max(span(size.rowSpan), card.minSize.rowSpan), card.maxSize.rowSpan),
  };
}

/**
 * The size the size button moves to: the preset after the current one, wrapping round.
 * A preset that would draw the same as the card does now at this column count is
 * skipped, so every press changes the card. When no preset would, the size it was given
 * comes back.
 */
export function nextPresetSize(
  card: CardDefinition,
  current: CardSize,
  columns: number = GRID_MAX_COLUMNS,
): CardSize {
  const drawn = clampCardSize(current, card, columns);
  const at = card.presets.findIndex((preset) => sameSize(preset, current));
  const next = [...card.presets.slice(at + 1), ...card.presets.slice(0, at + 1)]
    .map((preset) => clampCardSize(preset, card))
    .find((preset) => !sameSize(clampCardSize(preset, card, columns), drawn));
  return next ?? current;
}

/** The sizes a resizable card allows. */
export interface CardSizeRange {
  min: CardSize;
  max: CardSize;
  /** The sizes the size button cycles, in order. Left out: the smallest, then the largest. */
  presets?: readonly CardSize[];
  /** The size the card comes in at. Left out: its first preset. */
  defaultSize?: CardSize;
}

/** A card as a page writes it: `'fixed'` is one fact that stays 1x1. */
export interface CardSpec {
  key: string;
  title: string;
  page: CardPage;
  /** The group that decides who sees the card (access.md). Every card names one. */
  group: CardGroup;
  /** The card has a face drawn from totals and counts alone. Left out: it has none. */
  hasSummaryFace?: boolean;
  size: 'fixed' | CardSizeRange;
  /** Optional per-card clearance, capability, confidential-case, and auditor read-only policy. */
  accessPolicy?: CardAccessPolicy;
  /** Structured platform purpose (DR-016), required on all new cards. */
  purpose?: CardDefinition['purpose'];
}

const ONE_CELL: CardSize = { colSpan: 1, rowSpan: 1 };

function uniqueSizes(sizes: readonly CardSize[]): CardSize[] {
  return sizes.filter((size, index) => sizes.findIndex((other) => sameSize(other, size)) === index);
}

/**
 * Builds a card definition and checks it. The largest size is never below the smallest,
 * a preset outside the limits is dropped, and the default size is kept inside the
 * limits. A key that does not match `CARD_KEY_PATTERN` throws, because the saved layout
 * would refuse it. So does a group that is not one of `CARD_GROUPS`, because nobody
 * would be shown the card.
 */
export function defineCard(spec: CardSpec): CardDefinition {
  if (!CARD_KEY_PATTERN.test(spec.key)) {
    throw new Error(`Card key "${spec.key}" must match ${String(CARD_KEY_PATTERN)}.`);
  }
  if (!CARD_GROUPS.includes(spec.group)) {
    throw new Error(`Card "${spec.key}" must name one of the card groups in access.md.`);
  }
  const range: CardSizeRange = spec.size === 'fixed' ? { min: ONE_CELL, max: ONE_CELL } : spec.size;
  const minSize = cardSize(range.min.colSpan, range.min.rowSpan);
  const largest = cardSize(range.max.colSpan, range.max.rowSpan);
  const maxSize: CardSize = {
    colSpan: Math.max(minSize.colSpan, largest.colSpan),
    rowSpan: Math.max(minSize.rowSpan, largest.rowSpan),
  };
  const limits: CardLimits = { minSize, maxSize };
  const inside = uniqueSizes(
    (range.presets ?? [])
      .map((preset) => cardSize(preset.colSpan, preset.rowSpan))
      .filter((preset) => sameSize(clampCardSize(preset, limits), preset)),
  );
  const presets = inside.length > 0 ? inside : uniqueSizes([minSize, maxSize]);
  return {
    key: spec.key,
    title: spec.title,
    page: spec.page,
    group: spec.group,
    hasSummaryFace: spec.hasSummaryFace === true,
    fixed: sameSize(minSize, maxSize),
    minSize,
    maxSize,
    defaultSize: clampCardSize(range.defaultSize ?? inside[0] ?? minSize, limits),
    presets,
    ...(spec.accessPolicy ? { accessPolicy: spec.accessPolicy } : {}),
    ...(spec.purpose ? { purpose: spec.purpose } : {}),
  };
}
