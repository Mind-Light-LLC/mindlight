/**
 * Browser-side parser for `GenesisProposalV1 | GenesisCannotBuild`.
 *
 * Validates every Edge reply against closed icon, color, page, dataset, mark,
 * and catalog key lists. Cards with unknown view datasets, marks, or spec kinds
 * are downgraded to `cannotShow` (`reason: 'unsupported'`) rather than failing
 * the whole proposal.
 */

import {
  WIDGET_VIEW_DATASETS,
  WIDGET_VIEW_MARKS,
  type WidgetViewDataset,
  type WidgetViewMark,
} from '../widgetDescriptorV1';
import {
  GENESIS_CANNOT_SHOW_REASONS,
  GENESIS_CARD_KEY_PATTERN,
  GENESIS_COLOR_IDS,
  GENESIS_CONTRACT_VERSION,
  GENESIS_ICON_IDS,
  GENESIS_MAX_CANNOT_SHOW,
  GENESIS_MAX_CARDS,
  GENESIS_MAX_NAME,
  GENESIS_MAX_REASON,
  GENESIS_MAX_SHEET_ROWS,
  GENESIS_MAX_TITLE,
  GENESIS_MIN_TITLE,
  GENESIS_SOURCE_PAGES,
  type GenesisCannotShow,
  type GenesisCannotShowReason,
  type GenesisCardSource,
  type GenesisCardSpec,
  type GenesisColorId,
  type GenesisIconId,
  type GenesisProposalProvenance,
  type GenesisProposedCard,
  type GenesisResponseV1,
  type GenesisSourcePage,
} from './genesisContract';

export interface ParseGenesisOptions {
  catalogKeys?: readonly string[];
}

export type ParseGenesisResult =
  { ok: true; value: GenesisResponseV1 } | { ok: false; issues: readonly string[] };

const ICON_SET = new Set<string>(GENESIS_ICON_IDS);
const COLOR_SET = new Set<string>(GENESIS_COLOR_IDS);
const PAGE_SET = new Set<string>(GENESIS_SOURCE_PAGES);
const CANNOT_SHOW_SET = new Set<string>(GENESIS_CANNOT_SHOW_REASONS);
const DATASET_SET = new Set<string>(WIDGET_VIEW_DATASETS);
const MARK_SET = new Set<string>(WIDGET_VIEW_MARKS);
const SHA256_RE = /^[0-9a-f]{64}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseProvenance(raw: unknown): GenesisProposalProvenance | null {
  if (!isPlainObject(raw)) return null;
  const provider = raw.provider;
  const modelId = cleanText(raw.modelId);
  const promptSha256 = cleanText(raw.promptSha256);
  const proposedAt = cleanText(raw.proposedAt);
  if (provider !== 'openai' && provider !== 'anthropic') return null;
  if (!modelId || modelId.length > 160) return null;
  if (!SHA256_RE.test(promptSha256)) return null;
  if (!proposedAt || !Number.isFinite(Date.parse(proposedAt))) return null;
  return { provider, modelId, promptSha256, proposedAt };
}

function parseSource(raw: unknown): GenesisCardSource | null {
  if (!isPlainObject(raw)) return null;
  if (raw.kind === 'record') {
    const page = cleanText(raw.page);
    const fromLabel = cleanText(raw.fromLabel);
    if (!PAGE_SET.has(page) || !fromLabel || fromLabel.length > 80) return null;
    if (raw.count !== undefined) {
      if (!isPlainObject(raw.count)) return null;
      const value = raw.count.value;
      const noun = cleanText(raw.count.noun);
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        !noun ||
        noun.length > 40
      ) {
        return null;
      }
      return {
        kind: 'record',
        page: page as GenesisSourcePage,
        fromLabel,
        count: { value, noun },
      };
    }
    return { kind: 'record', page: page as GenesisSourcePage, fromLabel };
  }
  if (raw.kind === 'new_list') {
    const listName = cleanText(raw.listName);
    if (!listName || listName.length > 80) return null;
    return { kind: 'new_list', listName };
  }
  if (raw.kind === 'sheet') {
    const fileName = cleanText(raw.fileName);
    const rowCount = raw.rowCount;
    if (
      !fileName ||
      fileName.length > 200 ||
      typeof rowCount !== 'number' ||
      !Number.isInteger(rowCount) ||
      rowCount < 0 ||
      rowCount > GENESIS_MAX_SHEET_ROWS
    ) {
      return null;
    }
    return { kind: 'sheet', fileName, rowCount };
  }
  return null;
}

function parseSpec(
  raw: unknown,
  catalogSet: ReadonlySet<string> | null,
): GenesisCardSpec | 'unsupported' | null {
  if (!isPlainObject(raw) || typeof raw.kind !== 'string') return 'unsupported';
  if (raw.kind === 'registry') {
    const key = cleanText(raw.key);
    if (!key || !GENESIS_CARD_KEY_PATTERN.test(key)) return null;
    if (catalogSet && !catalogSet.has(key)) return null;
    return { kind: 'registry', key };
  }
  if (raw.kind === 'view') {
    const dataset = cleanText(raw.dataset);
    const mark = cleanText(raw.mark);
    if (!DATASET_SET.has(dataset) || !MARK_SET.has(mark)) return 'unsupported';
    return { kind: 'view', dataset: dataset as WidgetViewDataset, mark: mark as WidgetViewMark };
  }
  if (raw.kind === 'list') {
    const listName = cleanText(raw.listName);
    const mark = cleanText(raw.mark);
    if (!listName || listName.length > 80) return null;
    if (!MARK_SET.has(mark)) return 'unsupported';
    return { kind: 'list', listName, mark: mark as WidgetViewMark };
  }
  return 'unsupported';
}

function parseCannotShowItem(raw: unknown): GenesisCannotShow | null {
  if (!isPlainObject(raw)) return null;
  const topic = cleanText(raw.topic);
  const reason = cleanText(raw.reason);
  const detail = cleanText(raw.detail);
  if (
    !topic ||
    topic.length > GENESIS_MAX_TITLE ||
    !CANNOT_SHOW_SET.has(reason) ||
    !detail ||
    detail.length > GENESIS_MAX_REASON
  ) {
    return null;
  }
  return { topic, reason: reason as GenesisCannotShowReason, detail };
}

export function parseGenesisResponse(
  raw: unknown,
  options: ParseGenesisOptions = {},
): ParseGenesisResult {
  if (!isPlainObject(raw)) return { ok: false, issues: ['Response must be a JSON object.'] };
  if (raw.version !== GENESIS_CONTRACT_VERSION) {
    return { ok: false, issues: ['Unsupported genesis contract version.'] };
  }

  const provenance = parseProvenance(raw.provenance);
  if (!provenance) return { ok: false, issues: ['Proposal provenance is missing or invalid.'] };

  if (raw.kind === 'cannot_build') {
    const reason = cleanText(raw.reason);
    if (!reason || reason.length > GENESIS_MAX_REASON) {
      return { ok: false, issues: ['Cannot-build reason must be 1 to 240 characters.'] };
    }
    return { ok: true, value: { version: 1, kind: 'cannot_build', reason, provenance } };
  }

  if (raw.kind !== 'proposal') {
    return { ok: false, issues: ['Response kind must be proposal or cannot_build.'] };
  }

  const issues: string[] = [];
  const name = cleanText(raw.name);
  if (!name || name.length > GENESIS_MAX_NAME) {
    issues.push(`Workspace name must be 1 to ${GENESIS_MAX_NAME} characters.`);
  }
  const iconId = cleanText(raw.iconId);
  if (!ICON_SET.has(iconId)) issues.push(`Unknown iconId "${iconId}".`);
  const colorId = cleanText(raw.colorId);
  if (!COLOR_SET.has(colorId)) issues.push(`Unknown colorId "${colorId}".`);

  if (!Array.isArray(raw.cards)) {
    issues.push('cards must be an array.');
  } else if (raw.cards.length > GENESIS_MAX_CARDS) {
    issues.push(`cards must contain at most ${GENESIS_MAX_CARDS} items.`);
  }

  const rawCannotShow = raw.cannotShow === undefined ? [] : raw.cannotShow;
  if (!Array.isArray(rawCannotShow) || rawCannotShow.length > GENESIS_MAX_CANNOT_SHOW) {
    issues.push(`cannotShow must contain at most ${GENESIS_MAX_CANNOT_SHOW} items.`);
  }
  if (issues.length > 0) return { ok: false, issues };

  const cannotShow: GenesisCannotShow[] = [];
  for (const item of rawCannotShow as unknown[]) {
    const parsedItem = parseCannotShowItem(item);
    if (!parsedItem) return { ok: false, issues: ['Invalid cannotShow entry.'] };
    cannotShow.push(parsedItem);
  }

  const catalogSet = options.catalogKeys ? new Set<string>(options.catalogKeys) : null;
  const seenKeys = new Set<string>();
  const cards: GenesisProposedCard[] = [];

  for (const item of raw.cards as unknown[]) {
    if (!isPlainObject(item)) return { ok: false, issues: ['Card entry must be an object.'] };
    const key = cleanText(item.key);
    const title = cleanText(item.title);
    const reason = cleanText(item.reason);
    if (!GENESIS_CARD_KEY_PATTERN.test(key)) {
      return { ok: false, issues: [`Invalid card key "${key}".`] };
    }
    if (seenKeys.has(key)) return { ok: false, issues: [`Duplicate card key "${key}".`] };
    if (title.length < GENESIS_MIN_TITLE || title.length > GENESIS_MAX_TITLE) {
      return {
        ok: false,
        issues: [`Card title must be ${GENESIS_MIN_TITLE} to ${GENESIS_MAX_TITLE} characters.`],
      };
    }
    if (!reason || reason.length > GENESIS_MAX_REASON) {
      return { ok: false, issues: ['Card reason is missing or too long.'] };
    }
    const source = parseSource(item.source);
    if (!source) return { ok: false, issues: [`Invalid source on card "${key}".`] };
    const spec = parseSpec(item.spec, catalogSet);
    if (spec === null) return { ok: false, issues: [`Invalid spec on card "${key}".`] };
    seenKeys.add(key);
    if (spec === 'unsupported') {
      if (cannotShow.length < GENESIS_MAX_CANNOT_SHOW) {
        cannotShow.push({
          topic: title,
          reason: 'unsupported',
          detail: 'This card uses a data view that is not supported yet.',
        });
      }
      continue;
    }
    cards.push({ key, title, reason, source, spec });
  }

  return {
    ok: true,
    value: {
      version: 1,
      kind: 'proposal',
      name,
      iconId: iconId as GenesisIconId,
      colorId: colorId as GenesisColorId,
      cards,
      cannotShow,
      provenance,
    },
  };
}
