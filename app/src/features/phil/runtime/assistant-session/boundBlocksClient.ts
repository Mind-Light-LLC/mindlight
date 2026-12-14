import type {
  PhilBlock,
  PhilBlockKind,
  PhilDocumentBlock,
  PhilMetricBlock,
  PhilProseBlock,
  PhilSetupStepBlock,
  PhilToolInventoryBlock,
  PhilToolInventoryOption,
  PhilSurfaceBlock,
  PhilTableBlock,
} from '@/types/philEnvelope';
import {
  headerlessTableRowsToBulletMarkdown,
  isHeaderlessProseListTable,
} from './headerlessTableToProse';
import { boundBackgroundTaskBlockClient } from './boundBackgroundTaskBlock';
import { boundActivityBlockClient, boundCalloutBlockClient } from './boundActivityBlockClient';

/**
 * Defense-in-depth client bounding for the typed-block render list.
 *
 * The Edge `blocks.io.ts` bounds blocks on EMIT; this re-bounds them on INGEST,
 * the same way the card render edge is shape-guarded. It is intentionally a pure,
 * dependency-light mirror: the caps VALUES below are DUPLICATED from the Edge
 * `BLOCK_CAPS` (no cross-runtime import, per `.claude/rules/supabase.md`), and the
 * unit test asserts these numbers equal the documented Edge caps so drift is
 * caught loudly. It clamps the obvious unbounded vectors (list length, string
 * lengths, table shape) and drops a structurally unusable block; it is NOT a
 * second full validator, just a render-edge guard.
 *
 * No `any`.
 */

/** Mirror of the Edge `BLOCK_CAPS` numbers. Kept in lockstep by `boundBlocksClient.test.ts`. */
export const BLOCK_CAPS_CLIENT = {
  maxBlocks: 24,
  proseMarkdownMax: 4000,
  metricLabelMax: 120,
  metricValueMax: 80,
  metricUnitMax: 24,
  metricDeltaMax: 40,
  metricCaptionMax: 240,
  tableMaxColumns: 8,
  tableMaxRows: 50,
  tableHeaderMax: 80,
  tableCellMax: 400,
  tableCaptionMax: 240,
  calloutTitleMax: 120,
  calloutBodyMax: 2000,
  documentTitleMax: 160,
  documentBodyMax: 24000,
  documentDownloadNameMax: 120,
  surfaceTitleMax: 160,
  surfaceMaxNodes: 60,
  setupStepKeyMax: 80,
  setupAskMax: 160,
  setupWhyMax: 320,
  setupActionLabelMax: 48,
  setupProviderMax: 40,
  toolInventoryMaxOptions: 20,
  toolInventoryKeyMax: 40,
  toolInventoryLabelMax: 40,
  maxCitationsPerBlock: 8,
} as const;

/**
 * Mirror of the Edge `SETUP_STEP_COSTS`. The cost picks the affordances the card
 * offers, so an unknown one is DROPPED rather than defaulted: guessing it would
 * offer the wrong way out of the step.
 */
const SETUP_STEP_COSTS_CLIENT: readonly PhilSetupStepBlock['cost'][] = [
  'derived',
  'owner_knowledge',
  'credential',
];

/**
 * Mirror of the Edge `BLOCK_KINDS`. `entity_chip` is deliberately absent: it is a
 * declared kind with no member type in the `PhilBlock` union, and the assistant
 * message body filters it out before rendering.
 */
const KNOWN_KINDS: readonly PhilBlockKind[] = [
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
];

export const PHIL_BLOCK_PILLAR_ACCENTS = [
  'financials',
  'donors',
  'grants',
  'programs',
  'compliance',
] as const;

export type PhilBlockPillarAccent = (typeof PHIL_BLOCK_PILLAR_ACCENTS)[number];

export function normalizeBlockPillarAccent(value: unknown): PhilBlockPillarAccent | undefined {
  if (typeof value !== 'string') return undefined;
  return (PHIL_BLOCK_PILLAR_ACCENTS as readonly string[]).includes(value)
    ? (value as PhilBlockPillarAccent)
    : undefined;
}

function boundAccentClient<T extends object>(block: T, rawAccent: unknown): void {
  const accent = normalizeBlockPillarAccent(rawAccent);
  const target = block as T & { accent?: PhilBlockPillarAccent };
  if (accent) {
    target.accent = accent;
  } else {
    delete target.accent;
  }
}

function clamp(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function boundCitationsClient<T extends { citations?: unknown }>(block: T): void {
  const holder = block as { citations?: unknown };
  const max = BLOCK_CAPS_CLIENT.maxCitationsPerBlock;
  if (Array.isArray(holder.citations)) holder.citations = holder.citations.slice(0, max);
}

/**
 * Re-bound a surface block: clamp the title, truncate the node list. SIZE only,
 * exactly as the Edge does. The shape is NOT checked here on purpose: what a
 * surface must satisfy is the client component catalog, and `PhilSurfaceBlock`
 * runs `parseSurfaceDescriptor` against it before drawing anything.
 */
function boundSurfaceClient(block: PhilSurfaceBlock): PhilSurfaceBlock {
  const raw = (block.surface && typeof block.surface === 'object' ? block.surface : {}) as Record<
    string,
    unknown
  >;
  const nodes = Array.isArray(raw.nodes)
    ? raw.nodes.slice(0, BLOCK_CAPS_CLIENT.surfaceMaxNodes)
    : [];
  const out: PhilSurfaceBlock = { ...block, surface: { ...raw, nodes } };
  if (isNonEmptyString(block.title))
    out.title = clamp(block.title, BLOCK_CAPS_CLIENT.surfaceTitleMax);
  else delete out.title;
  boundCitationsClient(out);
  return out;
}

/** Re-bound a setup-step block: clamp every string the card renders. */
function boundSetupStepClient(block: PhilSetupStepBlock): PhilSetupStepBlock {
  const out: PhilSetupStepBlock = {
    ...block,
    stepKey: clamp(block.stepKey, BLOCK_CAPS_CLIENT.setupStepKeyMax),
    ask: clamp(block.ask, BLOCK_CAPS_CLIENT.setupAskMax),
    actionLabel: clamp(block.actionLabel, BLOCK_CAPS_CLIENT.setupActionLabelMax),
  };
  if (isNonEmptyString(block.why)) out.why = clamp(block.why, BLOCK_CAPS_CLIENT.setupWhyMax);
  else delete out.why;
  if (isNonEmptyString(block.provider))
    out.provider = clamp(block.provider, BLOCK_CAPS_CLIENT.setupProviderMax);
  else delete out.provider;
  boundCitationsClient(out);
  return out;
}

/**
 * Re-bound a tool inventory: clamp the copy, drop options missing a key or a
 * label, deduplicate on key, cap the list.
 *
 * The dedupe matters at the render edge specifically. Two pills carrying the
 * same key would share selection state, so ticking one would appear to tick the
 * other at random depending on render order, which reads as a broken control.
 */
function boundToolInventoryClient(block: PhilToolInventoryBlock): PhilToolInventoryBlock {
  const options: PhilToolInventoryOption[] = [];
  const seen = new Set<string>();
  const raw = Array.isArray(block.options) ? block.options : [];
  for (const candidate of raw) {
    if (!candidate || typeof candidate !== 'object') continue;
    if (!isNonEmptyString(candidate.key) || !isNonEmptyString(candidate.label)) continue;
    const key = clamp(candidate.key.trim(), BLOCK_CAPS_CLIENT.toolInventoryKeyMax).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({
      key,
      label: clamp(candidate.label.trim(), BLOCK_CAPS_CLIENT.toolInventoryLabelMax),
    });
    if (options.length >= BLOCK_CAPS_CLIENT.toolInventoryMaxOptions) break;
  }

  const out: PhilToolInventoryBlock = {
    ...block,
    stepKey: clamp(block.stepKey, BLOCK_CAPS_CLIENT.setupStepKeyMax),
    ask: clamp(block.ask, BLOCK_CAPS_CLIENT.setupAskMax),
    actionLabel: clamp(block.actionLabel, BLOCK_CAPS_CLIENT.setupActionLabelMax),
    options,
  };
  if (isNonEmptyString(block.why)) out.why = clamp(block.why, BLOCK_CAPS_CLIENT.setupWhyMax);
  else delete out.why;
  if (isNonEmptyString(block.noneLabel))
    out.noneLabel = clamp(block.noneLabel, BLOCK_CAPS_CLIENT.setupActionLabelMax);
  else delete out.noneLabel;
  boundCitationsClient(out);
  return out;
}

/**
 * Re-bound + structurally re-validate one received block at the render edge.
 * Returns the bounded block, or `null` to drop a structurally unusable / unknown
 * one. Pure; never throws.
 */
function boundOneBlockClient(block: PhilBlock): PhilBlock | null {
  if (!block || typeof block !== 'object') return null;
  const kind = (block as { kind?: unknown }).kind;
  if (typeof kind !== 'string' || !KNOWN_KINDS.includes(kind as PhilBlockKind)) return null;

  switch (block.kind) {
    case 'prose': {
      if (!isNonEmptyString(block.markdown)) return null;
      const out: PhilProseBlock = {
        ...block,
        markdown: clamp(block.markdown, BLOCK_CAPS_CLIENT.proseMarkdownMax),
      };
      boundCitationsClient(out);
      return out;
    }
    case 'metric': {
      if (!isNonEmptyString(block.label) || !isNonEmptyString(block.value)) return null;
      const out: PhilMetricBlock = {
        ...block,
        label: clamp(block.label, BLOCK_CAPS_CLIENT.metricLabelMax),
        value: clamp(block.value, BLOCK_CAPS_CLIENT.metricValueMax),
      };
      if (isNonEmptyString(block.unit))
        out.unit = clamp(block.unit, BLOCK_CAPS_CLIENT.metricUnitMax);
      if (isNonEmptyString(block.delta))
        out.delta = clamp(block.delta, BLOCK_CAPS_CLIENT.metricDeltaMax);
      if (isNonEmptyString(block.caption))
        out.caption = clamp(block.caption, BLOCK_CAPS_CLIENT.metricCaptionMax);
      boundAccentClient(out, (block as { accent?: unknown }).accent);
      boundCitationsClient(out);
      return out;
    }
    case 'table': {
      const columns = (Array.isArray(block.columns) ? block.columns : [])
        .filter((c): c is string => typeof c === 'string')
        .slice(0, BLOCK_CAPS_CLIENT.tableMaxColumns)
        .map((c) => clamp(c, BLOCK_CAPS_CLIENT.tableHeaderMax));
      if (columns.length === 0) return null;
      const rows = (Array.isArray(block.rows) ? block.rows : [])
        .slice(0, BLOCK_CAPS_CLIENT.tableMaxRows)
        .map((row) => {
          const cells = Array.isArray(row) ? row : [];
          return columns.map((_, i) =>
            typeof cells[i] === 'string'
              ? clamp(cells[i] as string, BLOCK_CAPS_CLIENT.tableCellMax)
              : '',
          );
        });
      if (
        isHeaderlessProseListTable(columns, block.caption, (block as { title?: unknown }).title)
      ) {
        const markdown = headerlessTableRowsToBulletMarkdown(rows);
        if (!markdown) return null;
        const proseOut: PhilProseBlock = {
          kind: 'prose',
          markdown: clamp(markdown, BLOCK_CAPS_CLIENT.proseMarkdownMax),
          ...(Array.isArray(block.citations) ? { citations: block.citations } : {}),
        };
        boundCitationsClient(proseOut);
        return proseOut;
      }
      const out: PhilTableBlock = { ...block, columns, rows };
      if (isNonEmptyString(block.caption))
        out.caption = clamp(block.caption, BLOCK_CAPS_CLIENT.tableCaptionMax);
      boundAccentClient(out, (block as { accent?: unknown }).accent);
      boundCitationsClient(out);
      return out;
    }
    case 'callout':
      return boundCalloutBlockClient(block, BLOCK_CAPS_CLIENT);
    case 'activity':
      return boundActivityBlockClient(block);
    case 'document': {
      if (!isNonEmptyString(block.title) || !isNonEmptyString(block.body)) return null;
      const out: PhilDocumentBlock = {
        ...block,
        title: clamp(block.title, BLOCK_CAPS_CLIENT.documentTitleMax),
        format: block.format === 'markdown' ? block.format : 'markdown',
        body: clamp(block.body, BLOCK_CAPS_CLIENT.documentBodyMax),
      };
      if (isNonEmptyString(block.downloadName)) {
        // Reduce to a bare file name so a path segment can never reach the
        // renderer's `download` attribute.
        const bareName = block.downloadName.trim().split(/[/\\]/).pop() ?? '';
        if (bareName.length > 0) {
          out.downloadName = clamp(bareName, BLOCK_CAPS_CLIENT.documentDownloadNameMax);
        } else {
          delete out.downloadName;
        }
      }
      boundCitationsClient(out);
      return out;
    }
    case 'surface': {
      // A surface with no nodes draws nothing. Same drop rule as the Edge.
      const raw = block.surface;
      if (!raw || typeof raw !== 'object') return null;
      const nodes = (raw as { nodes?: unknown }).nodes;
      if (!Array.isArray(nodes) || nodes.length === 0) return null;
      return boundSurfaceClient(block);
    }
    case 'setup_step': {
      // No key means nothing to act on, no ask means nothing to say, and an
      // unknown cost would render the wrong affordances. All three drop.
      if (!isNonEmptyString(block.stepKey)) return null;
      if (!isNonEmptyString(block.ask)) return null;
      if (!isNonEmptyString(block.actionLabel)) return null;
      if (!SETUP_STEP_COSTS_CLIENT.includes(block.cost)) return null;
      return boundSetupStepClient(block);
    }
    case 'tool_inventory': {
      // Same floor the Edge applies, re-checked here because the render edge
      // trusts nothing: one option is not a multi-select, and rendering it would
      // assert we already know which system they run.
      if (!isNonEmptyString(block.stepKey)) return null;
      if (!isNonEmptyString(block.ask)) return null;
      if (!isNonEmptyString(block.actionLabel)) return null;
      const bounded = boundToolInventoryClient(block);
      if (bounded.options.length < 2) return null;
      return bounded;
    }
    case 'background_task':
      // The Start card. Bounded in its own module; dropped when the task table would refuse it.
      return boundBackgroundTaskBlockClient(block, BLOCK_CAPS_CLIENT.maxCitationsPerBlock);
    case 'card': {
      const card = (block as { card?: unknown }).card;
      if (!card || typeof card !== 'object') return null;
      return block;
    }
    default:
      return null;
  }
}

/**
 * Re-bound a received block list at the render edge: drop unusable / unknown
 * entries, clamp the list to `maxBlocks`. Tolerant of a non-array input (returns
 * `[]`). Pure; never throws.
 */
export function boundBlocksClient(blocks: unknown): PhilBlock[] {
  if (!Array.isArray(blocks)) return [];
  const out: PhilBlock[] = [];
  for (const raw of blocks) {
    const bounded = boundOneBlockClient(raw as PhilBlock);
    if (bounded) out.push(bounded);
    if (out.length >= BLOCK_CAPS_CLIENT.maxBlocks) break;
  }
  return out;
}
