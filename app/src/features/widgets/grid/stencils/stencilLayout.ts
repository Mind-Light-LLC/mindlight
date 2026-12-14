/**
 * How much a stencil can draw at a size. A card's height is its rows of the grid, less
 * the frame's border, padding, header and gap, so a face knows how many 44px rows fit
 * under its headline before the one button. Wide cards set the headline beside the rows
 * instead. A stale card gives its stale line the room of one row. On a phone every button
 * is a 44px target, the frame's own open button too, so a face there has less room.
 */
import { useSyncExternalStore } from 'react';
import { mediaBelow } from '@styles/breakpoints';
import { GRID_GAP, GRID_ROW_HEIGHT } from '../gridTypes';
import type { StencilView } from './stencilTypes';

/** What the frame and the face's one button take from a face. */
interface Budget {
  /** The frame's border (2), padding (32), header and the gap under it (8). */
  readonly chrome: number;
  /** The frame's stale line and the gap under it, which a stale face does not get. */
  readonly stale: number;
  /** The one button and the gap before it. */
  readonly foot: number;
}

/** A 28px header, a 36px stale line and a 36px button. */
const SCREEN: Budget = { chrome: 70, stale: 44, foot: 48 };
/** A phone's: a 44px header (the open button is a 44px target), stale line and button. */
const PHONE: Budget = { chrome: 86, stale: 52, foot: 52 };
/** A 44px row and the gap after it. */
const ROW = 48;
/** A headline number and its gap. */
const HEADLINE = 44;

function budget(view: Pick<StencilView, 'phone' | 'scale'>): Budget {
  const base = view.phone ? PHONE : SCREEN;
  const s = view.scale ?? 1;
  if (s === 1) return base;
  return {
    chrome: Math.round(base.chrome * s),
    stale: Math.round(base.stale * s),
    foot: Math.round(base.foot * s),
  };
}

/** The face's height in pixels at this size, under the stale line when there is one. */
export function faceHeight(
  view: Pick<StencilView, 'size' | 'stale' | 'phone' | 'rowHeight' | 'gap' | 'scale'>,
): number {
  const { chrome, stale } = budget(view);
  const rows = Math.max(1, view.size.rowSpan);
  const rowPx = view.rowHeight ?? GRID_ROW_HEIGHT;
  const gapPx = view.gap ?? GRID_GAP;
  const full = rows * rowPx + (rows - 1) * gapPx - chrome;
  return view.stale ? full - stale : full;
}

/** A wide card sets its headline beside its rows. */
export function isSide(view: Pick<StencilView, 'sizeClass'>): boolean {
  return view.sizeClass === 'wide';
}

/** The one button needs a second grid row; one row tall, the card itself opens. */
export function hasFoot(view: Pick<StencilView, 'size'>): boolean {
  return view.size.rowSpan > 1;
}

/**
 * A stale card one row tall: its stale line takes the room under the headline, so the
 * face keeps its headline and drops its rows, its plot and its longer lines.
 */
export function isTight(view: Pick<StencilView, 'size' | 'stale'>): boolean {
  return Boolean(view.stale) && view.size.rowSpan === 1;
}

/**
 * How many rows fit. `above` is any height drawn over the rows besides the headline
 * (a week strip, a progress bar). Never less than one, so a card always shows its first
 * item, unless the stale line has taken that row's room, or a phone's taller frame has:
 * a 1x1 card on a phone has no room for a row under its headline, and the headline speaks.
 */
export function rowCapacity(
  view: Pick<StencilView, 'size' | 'sizeClass' | 'stale' | 'phone' | 'rowHeight' | 'gap' | 'scale'>,
  above = 0,
  headline = true,
): number {
  const s = view.scale ?? 1;
  const headPx = s === 1 ? HEADLINE : Math.round(HEADLINE * s);
  const rowPx = s === 1 ? ROW : Math.round(ROW * s);
  const head = headline && !isSide(view) ? headPx : 0;
  const room = faceHeight(view) - head - above - (hasFoot(view) ? budget(view).foot : 0);
  return Math.max(view.stale || view.phone ? 0 : 1, Math.floor(room / rowPx));
}

/** Under the sm step (640px): a phone's screen, where every button is a 44px target. */
const PHONE_QUERY = mediaBelow('sm');

function phoneQuery(): MediaQueryList | undefined {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
  return window.matchMedia(PHONE_QUERY);
}

function onPhoneChange(change: () => void): () => void {
  const query = phoneQuery();
  query?.addEventListener('change', change);
  return () => query?.removeEventListener('change', change);
}

function isPhoneScreen(): boolean {
  return phoneQuery()?.matches ?? false;
}

/** Whether this is a phone's screen, so a face budgets for 44px controls. */
export function usePhoneScreen(): boolean {
  return useSyncExternalStore(onPhoneChange, isPhoneScreen, () => false);
}

/** A count as it reads, with thousands separated. */
export function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

/**
 * Horizontal token budgets, in characters, for every text slot a stencil or a generative
 * descriptor fills. A slot never wraps past its bubble: text over budget is cut at a word
 * and closed with an ellipsis, and the full text stays in the element's `title`.
 */
export const STENCIL_TEXT_BUDGETS = {
  chip: 18,
  cta: 22,
  eyebrow: 32,
  rowTitle: 56,
  calloutNote: 140,
} as const;

export type StencilTextSlot = keyof typeof STENCIL_TEXT_BUDGETS;

const ELLIPSIS = '\u2026';

/** Text cut to its slot's budget at a word boundary, or returned whole when it fits. */
export function clampStencilText(text: string, slot: StencilTextSlot | number): string {
  const budget = typeof slot === 'number' ? slot : STENCIL_TEXT_BUDGETS[slot];
  const clean = text.replace(/\s+/g, ' ').trim();
  if (budget <= 1 || clean.length <= budget) return clean.slice(0, Math.max(0, budget));
  const room = clean.slice(0, budget - 1);
  const lastSpace = room.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(budget * 0.6) ? room.slice(0, lastSpace) : room;
  return `${cut.replace(/[\s,.;:]+$/, '')}${ELLIPSIS}`;
}

/** Whether `clampStencilText` would shorten this text, so the caller can set `title`. */
export function isOverStencilBudget(text: string, slot: StencilTextSlot | number): boolean {
  return clampStencilText(text, slot) !== text.replace(/\s+/g, ' ').trim();
}

/** Where a money figure is drawn: a tight chart pill or chip, or a roomy header line. */
export type StencilMoneySlot = 'pill' | 'header';

/**
 * A money figure sized for its slot: `$148.4K` or `$12.5M` in a pill, `$148,400` in a
 * header. Negative amounts keep their sign in front of the dollar mark.
 */
export function compactSlotMoney(amount: number, slot: StencilMoneySlot): string {
  if (!Number.isFinite(amount)) return '$0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (slot === 'header') return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
  const units: readonly (readonly [number, string])[] = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (let i = 0; i < units.length; i += 1) {
    const [size, suffix] = units[i] ?? [1, ''];
    if (abs < size) continue;
    // Tenths in integer math, so $12,450,000 rounds half up to $12.5M.
    const tenths = Math.round(abs / (size / 10));
    const bigger = units[i - 1];
    if (tenths >= 9995 && bigger) return `${sign}$1${bigger[1]}`;
    const text = (tenths / 10).toFixed(1);
    return `${sign}$${text.replace(/\.0$/, '')}${suffix}`;
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

/** One bubble that draws past its own box, as the overflow gate reports it. */
export interface StencilBubbleOverflow {
  readonly element: Element;
  readonly text: string;
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}

/** Every `[data-stencil-bubble]` under `root` (and `root` itself) whose content overruns it. */
export function findBubbleOverflows(root: ParentNode): StencilBubbleOverflow[] {
  const bubbles: Element[] = [];
  if (root instanceof Element && root.hasAttribute('data-stencil-bubble')) bubbles.push(root);
  bubbles.push(...Array.from(root.querySelectorAll('[data-stencil-bubble]')));
  return bubbles
    .filter(
      (el) => !(el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1),
    )
    .map((el) => ({
      element: el,
      text: (el.textContent ?? '').trim().slice(0, 80),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
}

/**
 * The zero-bubble-overrun gate for tests: throws, naming each offender, when any bubble's
 * content is wider or taller than its box by more than one pixel of rounding.
 */
export function assertZeroBubbleOverflow(root: ParentNode): void {
  const overflows = findBubbleOverflows(root);
  if (overflows.length === 0) return;
  const lines = overflows.map(
    (o) =>
      `"${o.text}" scroll ${o.scrollWidth}x${o.scrollHeight} > client ${o.clientWidth}x${o.clientHeight}`,
  );
  throw new Error(`Stencil bubble overflow (${overflows.length}):\n${lines.join('\n')}`);
}
