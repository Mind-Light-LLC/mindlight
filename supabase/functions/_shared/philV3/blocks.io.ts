/**
 * Phil typed-block render stream io + pure validators (Edge / Deno runtime).
 *
 * The pure, side-effect-free surface of the native Phil typed-block system, the
 * sibling of `cards.io.ts`. Per the `<x>.io.ts` pattern this module has NO I/O,
 * NO provider, NO DB, NO `any`. It owns:
 *   - the caps object `BLOCK_CAPS` (the single edit point for every block count +
 *     string bound, mirroring `CARD_CAPS`),
 *   - the pure passes a producer runs over a candidate block before emit:
 *     `boundBlock` (clamp every count + length to BLOCK_CAPS, normalize ragged
 *     table rows, never emit unbounded), `validateBlock` (the structural + caps
 *     discipline; returns a bounded block or `null` to DROP it), and `boundBlocks`
 *     (cap the list length and drop unusable entries).
 *
 * The `PhilBlock` union + its per-kind member TYPES live in `envelope.ts`
 * (inside the byte-for-shape mirror region, because `PhilMessage.blocks`
 * references them and the drift guard compares that region across runtimes); this
 * module RE-EXPORTS them so the public block surface reads from here, exactly as
 * `cards.io.ts` re-exports `PhilCard`.
 *
 * The `card` block REUSES the existing `PhilCard` framework: `validateBlock`
 * runs the existing `validateCard` over the inner card (no card fork). Citation
 * bounding reuses the same `isPhilCitation` shape gate the card validator uses.
 *
 * Consumes the spine only via sibling modules. No cross-runtime
 * import. No `any`. No em dashes.
 */

import { isPhilCitation, type PhilCitation } from './citation.ts';
import type {
  PhilActivityBlock,
  PhilBackgroundTaskBlock,
  PhilBackgroundTaskChannel,
  PhilBlock,
  PhilBlockAccent,
  PhilBlockKind,
  PhilCalloutBlock,
  PhilCardBlock,
  PhilDocumentBlock,
  PhilSurfaceBlock,
  PhilSetupStepBlock,
  PhilToolInventoryBlock,
  PhilToolInventoryOption,
  PhilMetricBlock,
  PhilProseBlock,
  PhilTableBlock,
} from './envelope.ts';
import { validateCard } from './cards.io.ts';
import { validateBackgroundTaskBlock } from './backgroundTaskBlock.io.ts';
import {
  boundActivityBlock,
  boundCalloutHandoff,
  validateActivityBlock,
} from './blocksActivity.io.ts';

// Re-export the block types so the public surface reads from blocks.io.ts even
// though the canonical declarations live in the mirrored envelope region.
export type {
  PhilActivityBlock,
  PhilBackgroundTaskBlock,
  PhilBackgroundTaskChannel,
  PhilBlock,
  PhilBlockAccent,
  PhilBlockKind,
  PhilCalloutBlock,
  PhilCardBlock,
  PhilDocumentBlock,
  PhilSurfaceBlock,
  PhilSetupStepBlock,
  PhilToolInventoryBlock,
  PhilToolInventoryOption,
  PhilMetricBlock,
  PhilProseBlock,
  PhilTableBlock,
};

// WAVE4-COMPAT: remove in W4-C1
export type {
  PhilActivityBlock as PhilV3ActivityBlock,
  PhilBackgroundTaskBlock as PhilV3BackgroundTaskBlock,
  PhilBackgroundTaskChannel as PhilV3BackgroundTaskChannel,
  PhilBlock as PhilV3Block,
  PhilBlockAccent as PhilV3BlockAccent,
  PhilBlockKind as PhilV3BlockKind,
  PhilCalloutBlock as PhilV3CalloutBlock,
  PhilCardBlock as PhilV3CardBlock,
  PhilDocumentBlock as PhilV3DocumentBlock,
  PhilMetricBlock as PhilV3MetricBlock,
  PhilProseBlock as PhilV3ProseBlock,
  PhilSetupStepBlock as PhilV3SetupStepBlock,
  PhilSurfaceBlock as PhilV3SurfaceBlock,
  PhilTableBlock as PhilV3TableBlock,
  PhilToolInventoryBlock as PhilV3ToolInventoryBlock,
  PhilToolInventoryOption as PhilV3ToolInventoryOption,
};

// ─── Caps (the single edit point) ────────────────────────────────────────────

/**
 * Bounds that keep a block (and a turn's block list) bounded regardless of
 * provider output. Over-cap counts are sliced and over-long strings are truncated
 * by `boundBlock`; a block that cannot be made valid is dropped, never emitted
 * unbounded. Values mirror the existing `CARD_CAPS` order of magnitude.
 */
export const BLOCK_CAPS = {
  /** Max blocks emitted in one turn. */
  maxBlocks: 24,
  /** Bound on a prose block's markdown body. */
  proseMarkdownMax: 4000,
  /** Bound on a metric label. */
  metricLabelMax: 120,
  /** Bound on a metric display value. */
  metricValueMax: 80,
  /** Bound on a metric unit. */
  metricUnitMax: 24,
  /** Bound on a metric delta string. */
  metricDeltaMax: 40,
  /** Bound on a metric caption. */
  metricCaptionMax: 240,
  /** Max table columns. */
  tableMaxColumns: 8,
  /** Max table rows. */
  tableMaxRows: 50,
  /** Bound on a table header cell. */
  tableHeaderMax: 80,
  /** Bound on a table body cell. */
  tableCellMax: 400,
  /** Bound on a table caption. */
  tableCaptionMax: 240,
  /** Bound on a callout title. */
  calloutTitleMax: 120,
  /** Bound on a callout body (markdown). */
  calloutBodyMax: 2000,
  /** Bound on a document title (the header of the document surface). */
  documentTitleMax: 160,
  /**
   * Bound on a document body (markdown). Larger than `proseMarkdownMax` on
   * purpose: a board report or a grant narrative is the whole deliverable, not a
   * paragraph of chat. Still a hard cap, so a document is never unbounded.
   */
  documentBodyMax: 24000,
  /** Bound on a document download file name. */
  documentDownloadNameMax: 120,
  /** Bound on a surface block title. */
  surfaceTitleMax: 160,
  /**
   * Max nodes in one composed surface. The Edge bounds SIZE only; the client's
   * `parseSurfaceDescriptor` is what checks the shape against the component
   * catalog, because the catalog is a client concern and the client is what
   * renders. This cap exists so a runaway generator cannot emit a surface large
   * enough to matter before that check runs.
   */
  surfaceMaxNodes: 60,
  /** Bound on a setup step's ladder key. */
  setupStepKeyMax: 80,
  /**
   * Bound on the setup ask. Short on purpose: the ask is one outcome sentence,
   * and a generator that writes a paragraph here has misunderstood the surface.
   */
  setupAskMax: 160,
  /** Bound on the one-sentence why beneath the ask. */
  setupWhyMax: 320,
  /** Bound on the primary affordance's label. */
  setupActionLabelMax: 48,
  /** Bound on the connector key a credential step names. */
  setupProviderMax: 40,
  /**
   * Max tools offered in one inventory. Generous next to the 4-option clarify
   * cap because this surface is a recall aid, not a decision: the reader is
   * scanning for names they recognize, and a list that stops before their CRM
   * teaches them the answer is not here. Still bounded, because a runaway
   * producer emitting every connector in the catalog is a wall, not a question.
   */
  toolInventoryMaxOptions: 20,
  /** Bound on one tool's connector key. */
  toolInventoryKeyMax: 40,
  /** Bound on one tool's display label. */
  toolInventoryLabelMax: 40,
  /** Max citations attached to one block. */
  maxCitationsPerBlock: 8,
} as const;

/** The closed set of block kinds a `PhilBlock` may declare. */
export const BLOCK_KINDS: readonly PhilBlockKind[] = [
  'prose',
  'metric',
  'table',
  'callout',
  'activity',
  'card',
  'document',
  'surface',
  'setup_step',
  'tool_inventory',
  'background_task',
] as const;

/** The closed set of setup-step costs. Mirrors the workspace_setup.cost check constraint. */
export const SETUP_STEP_COSTS: readonly PhilSetupStepBlock['cost'][] = [
  'derived',
  'owner_knowledge',
  'credential',
] as const;

/** The closed set of document body formats. */
export const DOCUMENT_FORMATS: readonly PhilDocumentBlock['format'][] = ['markdown'] as const;

/** The closed set of metric delta directions. */
export const METRIC_DELTA_DIRECTIONS: readonly NonNullable<PhilMetricBlock['deltaDirection']>[] = [
  'up',
  'down',
  'flat',
] as const;

/** The closed set of pillar block accents. */
export const BLOCK_ACCENTS: readonly PhilBlockAccent[] = [
  'financials',
  'donors',
  'grants',
  'programs',
] as const;

/** The closed set of callout tones. */
export const CALLOUT_TONES: readonly PhilCalloutBlock['tone'][] = [
  'tip',
  'warning',
  'info',
  'block',
] as const;

// ─── Pure string + value bounding ────────────────────────────────────────────

/** Bound a string to a max length without an ellipsis character. Pure. */
function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** True for a non-empty trimmed string. */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Keep only shape-valid citations, bounded to `BLOCK_CAPS.maxCitationsPerBlock`. Pure. */
export function boundBlockCitations(citations: readonly PhilCitation[]): PhilCitation[] {
  const valid: PhilCitation[] = [];
  for (const raw of citations) {
    if (!isPhilCitation(raw)) continue;
    valid.push(raw);
    if (valid.length >= BLOCK_CAPS.maxCitationsPerBlock) break;
  }
  return valid;
}

/** Attach bounded citations to a block object when present and non-empty. Pure. */
function withBoundedCitations<T extends { citations?: PhilCitation[] }>(
  block: T,
  citations: PhilCitation[] | undefined,
): T {
  if (Array.isArray(citations) && citations.length > 0) {
    const bounded = boundBlockCitations(citations);
    if (bounded.length > 0) block.citations = bounded;
  }
  return block;
}

// ─── Per-kind bounding ────────────────────────────────────────────────────────

function boundProse(block: PhilProseBlock): PhilProseBlock {
  const bounded: PhilProseBlock = {
    kind: 'prose',
    markdown: boundText(block.markdown, BLOCK_CAPS.proseMarkdownMax),
  };
  return withBoundedCitations(bounded, block.citations);
}

function boundMetric(block: PhilMetricBlock): PhilMetricBlock {
  const bounded: PhilMetricBlock = {
    kind: 'metric',
    label: boundText(block.label, BLOCK_CAPS.metricLabelMax),
    value: boundText(block.value, BLOCK_CAPS.metricValueMax),
  };
  if (isNonEmptyString(block.unit)) bounded.unit = boundText(block.unit, BLOCK_CAPS.metricUnitMax);
  if (isNonEmptyString(block.delta))
    bounded.delta = boundText(block.delta, BLOCK_CAPS.metricDeltaMax);
  if (block.deltaDirection && METRIC_DELTA_DIRECTIONS.includes(block.deltaDirection)) {
    bounded.deltaDirection = block.deltaDirection;
  }
  if (isNonEmptyString(block.caption))
    bounded.caption = boundText(block.caption, BLOCK_CAPS.metricCaptionMax);
  if (block.accent && BLOCK_ACCENTS.includes(block.accent)) {
    bounded.accent = block.accent;
  }
  return withBoundedCitations(bounded, block.citations);
}

/**
 * Normalize a ragged table to a well-formed grid: cap + bound the columns, then
 * pad / truncate every row to the bounded column count so the rendered `<table>`
 * never indexes out of bounds. Pure.
 */
function boundTable(block: PhilTableBlock): PhilTableBlock {
  const columns = (Array.isArray(block.columns) ? block.columns : [])
    .filter((c): c is string => typeof c === 'string')
    .slice(0, BLOCK_CAPS.tableMaxColumns)
    .map((c) => boundText(c, BLOCK_CAPS.tableHeaderMax));
  const colCount = columns.length;

  const rawRows = Array.isArray(block.rows) ? block.rows : [];
  const rows: string[][] = [];
  for (const rawRow of rawRows.slice(0, BLOCK_CAPS.tableMaxRows)) {
    const cells = Array.isArray(rawRow) ? rawRow : [];
    const normalized: string[] = [];
    for (let i = 0; i < colCount; i += 1) {
      const cell = cells[i];
      normalized.push(typeof cell === 'string' ? boundText(cell, BLOCK_CAPS.tableCellMax) : '');
    }
    rows.push(normalized);
  }

  const bounded: PhilTableBlock = { kind: 'table', columns, rows };
  if (isNonEmptyString(block.caption))
    bounded.caption = boundText(block.caption, BLOCK_CAPS.tableCaptionMax);
  if (block.accent && BLOCK_ACCENTS.includes(block.accent)) {
    bounded.accent = block.accent;
  }
  return withBoundedCitations(bounded, block.citations);
}

function boundCallout(block: PhilCalloutBlock): PhilCalloutBlock {
  const tone = CALLOUT_TONES.includes(block.tone) ? block.tone : 'info';
  const bounded: PhilCalloutBlock = {
    kind: 'callout',
    tone,
    body: boundText(block.body, BLOCK_CAPS.calloutBodyMax),
  };
  if (isNonEmptyString(block.title))
    bounded.title = boundText(block.title, BLOCK_CAPS.calloutTitleMax);
  boundCalloutHandoff(block, bounded);
  return withBoundedCitations(bounded, block.citations);
}

/**
 * Bound a document: clamp the title / body / download name, and force `format` to
 * a known member (an unknown format falls back to `markdown`, the only body the
 * renderer's sanitizer understands). A download name is reduced to a bare file
 * name so it can never carry a path segment into a client `download` attribute.
 * Pure.
 */
function boundDocument(block: PhilDocumentBlock): PhilDocumentBlock {
  const bounded: PhilDocumentBlock = {
    kind: 'document',
    title: boundText(block.title, BLOCK_CAPS.documentTitleMax),
    format: DOCUMENT_FORMATS.includes(block.format) ? block.format : 'markdown',
    body: boundText(block.body, BLOCK_CAPS.documentBodyMax),
  };
  if (isNonEmptyString(block.downloadName)) {
    const bareName = block.downloadName.trim().split(/[/\\]/).pop() ?? '';
    if (bareName.length > 0) {
      bounded.downloadName = boundText(bareName, BLOCK_CAPS.documentDownloadNameMax);
    }
  }
  return withBoundedCitations(bounded, block.citations);
}

// ─── The block bounding pass (clamp every count + length) ─────────────────────

/**
 * Clamp a candidate block to `BLOCK_CAPS` by kind: bound every string, cap +
 * normalize table columns / rows, keep only shape-valid bounded citations. For a
 * `card` block, the inner card is NOT bounded here (the card has its own
 * `boundCard` inside `validateCard`); `boundBlock` returns it untouched and
 * `validateBlock` runs `validateCard`. Returns the bounded block. PURE: it does
 * not decide validity (that is `validateBlock`); it only bounds. Never throws.
 */
/**
 * Bound a setup-step block. Every string is clamped; the ladder counters are
 * coerced to non-negative integers so a malformed pair cannot render a nonsense
 * progress track. Validity (a known cost, a non-empty ask) is `validateBlock`.
 */
function boundSetupStep(block: PhilSetupStepBlock): PhilSetupStepBlock {
  const bounded: PhilSetupStepBlock = {
    kind: 'setup_step',
    stepKey: boundText(block.stepKey, BLOCK_CAPS.setupStepKeyMax),
    ask: boundText(block.ask, BLOCK_CAPS.setupAskMax),
    cost: block.cost,
    actionLabel: boundText(block.actionLabel, BLOCK_CAPS.setupActionLabelMax),
  };
  if (isNonEmptyString(block.why)) {
    bounded.why = boundText(block.why, BLOCK_CAPS.setupWhyMax);
  }
  if (isNonEmptyString(block.provider)) {
    bounded.provider = boundText(block.provider, BLOCK_CAPS.setupProviderMax);
  }
  if (Array.isArray(block.citations)) {
    bounded.citations = boundBlockCitations(block.citations);
  }
  return bounded;
}

/**
 * Bound a tool inventory. Options are clamped, deduplicated on key, and any
 * entry missing a key or a label is DROPPED rather than repaired.
 *
 * Dedupe is not cosmetic. The same connector arriving twice renders as two
 * identical pills, and selecting one of them leaves the other unselected next to
 * it, which reads as a broken control rather than a duplicate row.
 */
function boundToolInventory(block: PhilToolInventoryBlock): PhilToolInventoryBlock {
  const options: PhilToolInventoryOption[] = [];
  const seen = new Set<string>();
  const raw = Array.isArray(block.options) ? block.options : [];
  for (const candidate of raw) {
    if (!candidate || typeof candidate !== 'object') continue;
    if (!isNonEmptyString(candidate.key) || !isNonEmptyString(candidate.label)) continue;
    const key = boundText(candidate.key, BLOCK_CAPS.toolInventoryKeyMax).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({ key, label: boundText(candidate.label, BLOCK_CAPS.toolInventoryLabelMax) });
    if (options.length >= BLOCK_CAPS.toolInventoryMaxOptions) break;
  }

  const bounded: PhilToolInventoryBlock = {
    kind: 'tool_inventory',
    stepKey: boundText(block.stepKey, BLOCK_CAPS.setupStepKeyMax),
    ask: boundText(block.ask, BLOCK_CAPS.setupAskMax),
    options,
    actionLabel: boundText(block.actionLabel, BLOCK_CAPS.setupActionLabelMax),
  };
  if (isNonEmptyString(block.why)) {
    bounded.why = boundText(block.why, BLOCK_CAPS.setupWhyMax);
  }
  if (isNonEmptyString(block.noneLabel)) {
    bounded.noneLabel = boundText(block.noneLabel, BLOCK_CAPS.setupActionLabelMax);
  }
  if (Array.isArray(block.citations)) {
    bounded.citations = boundBlockCitations(block.citations);
  }
  return bounded;
}

/**
 * Bound a surface block. Size only: the node list is truncated and the title
 * clamped. Shape is deliberately NOT checked here (see `PhilSurfaceBlock`).
 */
function boundSurface(block: PhilSurfaceBlock): PhilSurfaceBlock {
  const raw = (block.surface && typeof block.surface === 'object' ? block.surface : {}) as Record<
    string,
    unknown
  >;
  const nodes = Array.isArray(raw.nodes) ? raw.nodes.slice(0, BLOCK_CAPS.surfaceMaxNodes) : [];
  const bounded: PhilSurfaceBlock = {
    kind: 'surface',
    surface: { ...raw, nodes },
  };
  if (isNonEmptyString(block.title)) {
    bounded.title = boundText(block.title, BLOCK_CAPS.surfaceTitleMax);
  }
  if (Array.isArray(block.citations)) {
    bounded.citations = boundBlockCitations(block.citations);
  }
  return bounded;
}

export function boundBlock(block: PhilBlock): PhilBlock {
  switch (block.kind) {
    case 'prose':
      return boundProse(block);
    case 'metric':
      return boundMetric(block);
    case 'table':
      return boundTable(block);
    case 'callout':
      return boundCallout(block);
    case 'activity':
      return boundActivityBlock(block);
    case 'document':
      return boundDocument(block);
    case 'surface':
      return boundSurface(block);
    case 'setup_step':
      return boundSetupStep(block);
    case 'tool_inventory':
      return boundToolInventory(block);
    case 'background_task':
      return validateBackgroundTaskBlock(block) ?? block;
    case 'card':
      return block;
    default:
      return block;
  }
}

// ─── The validate pass (structure + caps) ────────────────────────────────────

/**
 * Validate + bound one candidate block. The pipeline:
 *   1. Reject a block with an unknown `kind`.
 *   2. Reject a structurally unusable block per kind (e.g. prose with no markdown,
 *      a metric with no label or value, a table with no columns, a callout with no
 *      body).
 *   3. `boundBlock`: clamp every count + length; normalize ragged table rows; keep
 *      only shape-valid citations.
 *   4. For a `card` block, run the existing `validateCard` over the inner card; if
 *      it drops the card (returns `null`), the whole block is DROPPED.
 * Returns the bounded, valid block, or `null` to DROP it. PURE; never throws.
 */
export function validateBlock(block: PhilBlock): PhilBlock | null {
  if (!block || typeof block !== 'object') return null;
  const kind = (block as { kind?: unknown }).kind;
  if (typeof kind !== 'string' || !BLOCK_KINDS.includes(kind as PhilBlockKind)) {
    return null;
  }

  switch (block.kind) {
    case 'prose': {
      if (!isNonEmptyString(block.markdown)) return null;
      return boundProse(block);
    }
    case 'metric': {
      if (!isNonEmptyString(block.label) || !isNonEmptyString(block.value)) return null;
      return boundMetric(block);
    }
    case 'table': {
      const bounded = boundTable(block);
      if (bounded.columns.length === 0) return null;
      return bounded;
    }
    case 'callout': {
      if (!isNonEmptyString(block.body)) return null;
      return boundCallout(block);
    }
    case 'activity':
      return validateActivityBlock(block);
    case 'surface': {
      // A surface with no nodes draws nothing, so it is dropped here rather
      // than sent for the client to reject. Everything beyond "has nodes" is
      // the client's catalog check, which the Edge cannot perform.
      const raw = block.surface;
      if (!raw || typeof raw !== 'object') return null;
      const nodes = (raw as { nodes?: unknown }).nodes;
      if (!Array.isArray(nodes) || nodes.length === 0) return null;
      return boundSurface(block);
    }
    case 'document': {
      // A document with no title or no body is not a document. Drop it rather
      // than render an empty page with a header.
      if (!isNonEmptyString(block.title) || !isNonEmptyString(block.body)) return null;
      return boundDocument(block);
    }
    case 'setup_step': {
      // A step with no key cannot be acted on, and one with no ask has nothing
      // to say. An unknown cost is dropped rather than defaulted: the cost picks
      // the affordances, so guessing it would offer the wrong way out.
      if (!isNonEmptyString(block.stepKey)) return null;
      if (!isNonEmptyString(block.ask)) return null;
      if (!isNonEmptyString(block.actionLabel)) return null;
      if (!SETUP_STEP_COSTS.includes(block.cost)) return null;
      return boundSetupStep(block);
    }
    case 'tool_inventory': {
      // A question with nothing to tick is not a question. Two is the floor for
      // the same reason the clarify chips use it: one option is a button
      // pretending to be a choice, and here it would also imply we believe the
      // org runs exactly that tool, which is the assumption this block exists to
      // stop making.
      if (!isNonEmptyString(block.stepKey)) return null;
      if (!isNonEmptyString(block.ask)) return null;
      if (!isNonEmptyString(block.actionLabel)) return null;
      const bounded = boundToolInventory(block);
      if (bounded.options.length < 2) return null;
      return bounded;
    }
    case 'card': {
      const validCard = validateCard(block.card);
      if (!validCard) return null;
      const bounded: PhilCardBlock = { kind: 'card', card: validCard };
      return bounded;
    }
    case 'background_task':
      return validateBackgroundTaskBlock(block);
    default:
      return null;
  }
}

// ─── The list pass (cap length + drop unusable) ──────────────────────────────

/**
 * Validate + bound a candidate block list: drop every unusable block via
 * `validateBlock`, then cap the surviving list to `BLOCK_CAPS.maxBlocks`. Tolerant
 * of a non-array input (returns `[]`). PURE; never throws.
 */
export function boundBlocks(blocks: readonly PhilBlock[] | null | undefined): PhilBlock[] {
  if (!Array.isArray(blocks)) return [];
  const valid: PhilBlock[] = [];
  for (const raw of blocks) {
    const bounded = validateBlock(raw);
    if (bounded) valid.push(bounded);
    if (valid.length >= BLOCK_CAPS.maxBlocks) break;
  }
  return valid;
}
