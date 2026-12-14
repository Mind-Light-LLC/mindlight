/**
 * Geometry for the Overview money flow. Pure numbers, no SVG.
 *
 * Kept apart from the renderer because the properties worth guaranteeing are
 * arithmetic, not visual, and a test that reads path strings proves nothing.
 * The three the tests hold:
 *
 *   ONE SCALE.     Every column is measured in the same px-per-dollar. A
 *                  ribbon's thickness therefore means the same amount wherever
 *                  it is on the page. `buildMoneyFlow` balances each fund so
 *                  the three column totals are equal, which is what makes a
 *                  single scale possible at all.
 *   EXACT TILING.  The ribbons meeting a band cover it completely and overlap
 *                  nowhere. A gap between ribbons at a band edge is money the
 *                  diagram has lost.
 *   STABLE ORDER.  Links are placed in a fixed order on both ends, so the
 *                  picture does not reshuffle between renders of the same data.
 *
 * Columns are centred rather than stretched. A column with fewer bands is
 * shorter, because stretching it would silently give it a different scale.
 */
import type { ColumnKey, FlowLink, FlowNode, MoneyFlowModel } from './moneyFlowModel';

export interface FlowLayoutOptions {
  /** Total vertical space for the tallest column, in px. */
  height: number;
  /** Space between bands within a column, in px. */
  gap: number;
}

export interface PlacedBand {
  key: string;
  column: ColumnKey;
  label: string;
  amountUsd: number;
  y: number;
  h: number;
  synthetic: boolean;
}

export interface PlacedRibbon {
  fromKey: string;
  toKey: string;
  amountUsd: number;
  /** Top edge and thickness where the ribbon leaves its source band. */
  y1: number;
  h1: number;
  /** Top edge and thickness where it meets its target band. */
  y2: number;
  h2: number;
}

export interface FlowGeometry {
  bands: PlacedBand[];
  ribbons: PlacedRibbon[];
  /** Pixels per dollar. One value for the whole diagram, by construction. */
  scale: number;
}

const sum = (nodes: readonly FlowNode[]): number =>
  nodes.reduce((acc, n) => acc + Math.max(0, n.amountUsd), 0);

/** Place one column's bands, centred in `height`. */
function placeColumn(
  nodes: readonly FlowNode[],
  column: ColumnKey,
  scale: number,
  opts: FlowLayoutOptions,
): PlacedBand[] {
  if (nodes.length === 0) return [];
  const spanned = sum(nodes) * scale + opts.gap * (nodes.length - 1);
  let cursor = Math.max(0, (opts.height - spanned) / 2);

  return nodes.map((node) => {
    const h = Math.max(0, node.amountUsd) * scale;
    const band: PlacedBand = {
      key: node.key,
      column,
      label: node.label,
      amountUsd: node.amountUsd,
      y: cursor,
      h,
      synthetic: node.synthetic,
    };
    cursor += h + opts.gap;
    return band;
  });
}

/**
 * Place one group of links between two placed columns.
 *
 * Both ends advance a cursor that starts at the band's own top edge, so the
 * ribbons tile each band exactly. Links are sorted by the placed order of their
 * endpoints, which both fixes the order and keeps crossings to a minimum.
 */
function placeLinks(
  links: readonly FlowLink[],
  fromBands: readonly PlacedBand[],
  toBands: readonly PlacedBand[],
  scale: number,
): PlacedRibbon[] {
  const fromIndex = new Map(fromBands.map((b, i) => [b.key, i]));
  const toIndex = new Map(toBands.map((b, i) => [b.key, i]));

  const relevant = links.filter((l) => fromIndex.has(l.fromKey) && toIndex.has(l.toKey));

  const ordered = [...relevant].sort(
    (a, b) =>
      (fromIndex.get(a.fromKey) ?? 0) - (fromIndex.get(b.fromKey) ?? 0) ||
      (toIndex.get(a.toKey) ?? 0) - (toIndex.get(b.toKey) ?? 0),
  );

  const fromCursor = new Map(fromBands.map((b) => [b.key, b.y]));
  const toCursor = new Map(toBands.map((b) => [b.key, b.y]));

  return ordered.map((link) => {
    const h = Math.max(0, link.amountUsd) * scale;
    const y1 = fromCursor.get(link.fromKey) ?? 0;
    const y2 = toCursor.get(link.toKey) ?? 0;
    fromCursor.set(link.fromKey, y1 + h);
    toCursor.set(link.toKey, y2 + h);
    return {
      fromKey: link.fromKey,
      toKey: link.toKey,
      amountUsd: link.amountUsd,
      y1,
      h1: h,
      y2,
      h2: h,
    };
  });
}

export function layoutMoneyFlow(model: MoneyFlowModel, opts: FlowLayoutOptions): FlowGeometry {
  const empty: FlowGeometry = { bands: [], ribbons: [], scale: 0 };
  if (model.state !== 'ready') return empty;

  // Equal by construction: every fund is balanced in `buildMoneyFlow`. Taking
  // the max rather than trusting one of them keeps a rounding drift from
  // pushing a column past the frame.
  const total = Math.max(sum(model.sources), sum(model.funds), sum(model.uses));
  if (total <= 0) return empty;

  const widest = Math.max(model.sources.length, model.funds.length, model.uses.length);
  const usable = opts.height - opts.gap * Math.max(0, widest - 1);
  if (usable <= 0) return empty;

  const scale = usable / total;

  const sources = placeColumn(model.sources, 'sources', scale, opts);
  const funds = placeColumn(model.funds, 'funds', scale, opts);
  const uses = placeColumn(model.uses, 'uses', scale, opts);

  return {
    bands: [...sources, ...funds, ...uses],
    ribbons: [
      ...placeLinks(model.links, sources, funds, scale),
      ...placeLinks(model.links, funds, uses, scale),
    ],
    scale,
  };
}

/**
 * SVG path for one ribbon: bezier along the top edge, straight down the target
 * face, bezier back along the bottom, closed. Control points sit at the
 * midpoint so both curves are symmetric and the band never bulges past its
 * endpoints.
 */
export function ribbonPath(ribbon: PlacedRibbon, x1: number, x2: number): string {
  const mid = (x1 + x2) / 2;
  const { y1, h1, y2, h2 } = ribbon;
  return [
    `M ${x1} ${y1}`,
    `C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
    `L ${x2} ${y2 + h2}`,
    `C ${mid} ${y2 + h2}, ${mid} ${y1 + h1}, ${x1} ${y1 + h1}`,
    'Z',
  ].join(' ');
}
