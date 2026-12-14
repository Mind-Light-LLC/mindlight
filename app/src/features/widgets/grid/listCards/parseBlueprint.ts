/**
 * Strict runtime parser for workspace blueprint JSON files.
 * Rejects unknown faces, field kinds, sensitivities, iconIds, colorIds,
 * invalid card keys, duplicate card keys, and out-of-range grid spans.
 */
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '@lib/workspaceVisualIdentity';
import { CARD_GROUPS, CARD_KEY_PATTERN, type CardGroup } from '../gridTypes';
import {
  BLUEPRINT_FACES,
  BLUEPRINT_FIELD_KINDS,
  BLUEPRINT_OUTCOMES,
  BLUEPRINT_SENSITIVITIES,
  BLUEPRINT_SOURCE_KINDS,
  type BlueprintCardOutcome,
  type BlueprintCardSource,
  type BlueprintCardSpec,
  type BlueprintFace,
  type BlueprintFieldKind,
  type BlueprintFieldSensitivity,
  type BlueprintLegendEntry,
  type BlueprintListField,
  type BlueprintListSpec,
  type BlueprintOrg,
  type BlueprintSourceKind,
  type WorkspaceBlueprint,
} from './blueprintTypes';

const VALID_FACES = new Set<string>(BLUEPRINT_FACES);
const VALID_FIELD_KINDS = new Set<string>(BLUEPRINT_FIELD_KINDS);
const VALID_SENSITIVITIES = new Set<string>(BLUEPRINT_SENSITIVITIES);
const VALID_SOURCE_KINDS = new Set<string>(BLUEPRINT_SOURCE_KINDS);
const VALID_OUTCOMES = new Set<string>(BLUEPRINT_OUTCOMES);
const VALID_GROUPS = new Set<string>(CARD_GROUPS);
const VALID_ICON_IDS = new Set<string>(WORKSPACE_ICON_OPTIONS.map((o) => o.id));
const VALID_COLOR_IDS = new Set<string>(WORKSPACE_COLOR_OPTIONS.map((o) => o.id));

export class BlueprintParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlueprintParseError';
  }
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BlueprintParseError(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function reqString(obj: Record<string, unknown>, key: string, path: string): string {
  const val = obj[key];
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new BlueprintParseError(`${path}.${key} must be a non-empty string`);
  }
  return val;
}

function optString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
): string | null | undefined {
  const val = obj[key];
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') {
    throw new BlueprintParseError(`${path}.${key} must be a string or null`);
  }
  return val;
}

function optStringArray(
  obj: Record<string, unknown>,
  key: string,
  path: string,
): readonly string[] | undefined {
  const val = obj[key];
  if (val === undefined) return undefined;
  if (!Array.isArray(val) || !val.every((item) => typeof item === 'string')) {
    throw new BlueprintParseError(`${path}.${key} must be an array of strings`);
  }
  return val as string[];
}

function parseEnum<T extends string>(
  value: unknown,
  allowed: ReadonlySet<string>,
  path: string,
): T {
  if (typeof value !== 'string' || !allowed.has(value)) {
    throw new BlueprintParseError(`${path} has invalid value: ${String(value)}`);
  }
  return value as T;
}

function parseOrg(raw: unknown): BlueprintOrg | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const obj = asRecord(raw, 'org');
  return {
    name: reqString(obj, 'name', 'org'),
    city: optString(obj, 'city', 'org'),
    category: optString(obj, 'category', 'org'),
  };
}

function parseListField(raw: unknown, path: string): BlueprintListField {
  const obj = asRecord(raw, path);
  const options = optStringArray(obj, 'options', path);
  return {
    key: reqString(obj, 'key', path),
    label: reqString(obj, 'label', path),
    kind: parseEnum<BlueprintFieldKind>(obj.kind, VALID_FIELD_KINDS, `${path}.kind`),
    sensitivity: parseEnum<BlueprintFieldSensitivity>(
      obj.sensitivity,
      VALID_SENSITIVITIES,
      `${path}.sensitivity`,
    ),
    ...(obj.lockLabel !== undefined ? { lockLabel: optString(obj, 'lockLabel', path) } : {}),
    ...(options !== undefined ? { options } : {}),
  };
}

function parseList(raw: unknown, index: number): BlueprintListSpec {
  const path = `lists[${index}]`;
  const obj = asRecord(raw, path);
  if (!Array.isArray(obj.fields)) {
    throw new BlueprintParseError(`${path}.fields must be an array`);
  }
  const rowCount = obj.rowCount;
  if (
    rowCount !== undefined &&
    rowCount !== null &&
    (typeof rowCount !== 'number' || rowCount < 0)
  ) {
    throw new BlueprintParseError(`${path}.rowCount must be a non-negative number or null`);
  }
  return {
    key: reqString(obj, 'key', path),
    label: reqString(obj, 'label', path),
    ...(obj.importedFrom !== undefined
      ? { importedFrom: optString(obj, 'importedFrom', path) }
      : {}),
    ...(rowCount !== undefined ? { rowCount: rowCount as number | null } : {}),
    fields: obj.fields.map((field, fi) => parseListField(field, `${path}.fields[${fi}]`)),
  };
}

function parseLegend(raw: unknown, path: string): readonly BlueprintLegendEntry[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    throw new BlueprintParseError(`${path}.legend must be an array`);
  }
  return raw.map((item, idx) => {
    const rec = asRecord(item, `${path}.legend[${idx}]`);
    const total = rec.total;
    if (total !== undefined && total !== null && typeof total !== 'number') {
      throw new BlueprintParseError(`${path}.legend[${idx}].total must be a number or null`);
    }
    return {
      label: reqString(rec, 'label', `${path}.legend[${idx}]`),
      ...(total !== undefined ? { total: total as number | null } : {}),
      ...(rec.series !== undefined
        ? { series: optString(rec, 'series', `${path}.legend[${idx}]`) }
        : {}),
    };
  });
}

function parseSource(raw: unknown, path: string): BlueprintCardSource {
  const obj = asRecord(raw, path);
  const rawLabel = obj.label;
  let label: string;
  if (rawLabel === null || rawLabel === undefined) {
    label = '';
  } else if (typeof rawLabel === 'string') {
    label = rawLabel;
  } else {
    throw new BlueprintParseError(`${path}.label must be a string or null`);
  }
  return {
    kind: parseEnum<BlueprintSourceKind>(obj.kind, VALID_SOURCE_KINDS, `${path}.kind`),
    ...(obj.dataset !== undefined ? { dataset: optString(obj, 'dataset', path) } : {}),
    ...(obj.listKey !== undefined ? { listKey: optString(obj, 'listKey', path) } : {}),
    label,
  };
}

function parseCard(raw: unknown, index: number): BlueprintCardSpec {
  const path = `cards[${index}]`;
  const obj = asRecord(raw, path);
  const key = reqString(obj, 'key', path);
  if (!CARD_KEY_PATTERN.test(key)) {
    throw new BlueprintParseError(`${path}.key "${key}" does not match CARD_KEY_PATTERN`);
  }
  const hasSummaryFace = obj.hasSummaryFace === undefined ? true : obj.hasSummaryFace;
  if (typeof hasSummaryFace !== 'boolean') {
    throw new BlueprintParseError(`${path}.hasSummaryFace must be a boolean`);
  }
  const group: CardGroup =
    obj.group === undefined
      ? 'programs'
      : parseEnum<CardGroup>(obj.group, VALID_GROUPS, `${path}.group`);
  const grid = asRecord(obj.grid, `${path}.grid`);
  const cols = grid.cols;
  const rows = grid.rows;
  if (
    typeof cols !== 'number' ||
    !Number.isInteger(cols) ||
    cols < 1 ||
    cols > 4 ||
    typeof rows !== 'number' ||
    !Number.isInteger(rows) ||
    rows < 1 ||
    rows > 3
  ) {
    throw new BlueprintParseError(`${path}.grid must have integer cols 1..4 and rows 1..3`);
  }
  let parsedRows: readonly Record<string, unknown>[] | undefined;
  if (obj.rows !== undefined) {
    if (!Array.isArray(obj.rows)) {
      throw new BlueprintParseError(`${path}.rows must be an array`);
    }
    parsedRows = obj.rows.map((r, ri) => asRecord(r, `${path}.rows[${ri}]`));
  }

  return {
    key,
    title: reqString(obj, 'title', path),
    group,
    hasSummaryFace,
    grid: { cols, rows },
    face: parseEnum<BlueprintFace>(obj.face, VALID_FACES, `${path}.face`),
    source: parseSource(obj.source, `${path}.source`),
    ...(obj.icon !== undefined ? { icon: optString(obj, 'icon', path) } : {}),
    ...(obj.headline !== undefined ? { headline: optString(obj, 'headline', path) } : {}),
    ...(obj.sub !== undefined ? { sub: optString(obj, 'sub', path) } : {}),
    ...(obj.columns !== undefined ? { columns: optStringArray(obj, 'columns', path) } : {}),
    ...(parsedRows !== undefined ? { rows: parsedRows } : {}),
    ...(obj.lockPill !== undefined ? { lockPill: optString(obj, 'lockPill', path) } : {}),
    ...(obj.actions !== undefined ? { actions: optStringArray(obj, 'actions', path) } : {}),
    ...(obj.footnote !== undefined ? { footnote: optString(obj, 'footnote', path) } : {}),
    ...(obj.pill !== undefined ? { pill: optString(obj, 'pill', path) } : {}),
    ...(obj.axis !== undefined ? { axis: optStringArray(obj, 'axis', path) } : {}),
    ...(obj.legend !== undefined ? { legend: parseLegend(obj.legend, path) } : {}),
    ...(obj.lookedIn !== undefined ? { lookedIn: optStringArray(obj, 'lookedIn', path) } : {}),
    ...(obj.outcome !== undefined
      ? { outcome: parseEnum<BlueprintCardOutcome>(obj.outcome, VALID_OUTCOMES, `${path}.outcome`) }
      : {}),
  };
}

export function parseBlueprint(raw: unknown): WorkspaceBlueprint {
  const root = asRecord(raw, 'blueprint');
  const id = reqString(root, 'id', 'blueprint');
  const ws = asRecord(root.workspace, 'workspace');
  const iconId = reqString(ws, 'iconId', 'workspace');
  if (!VALID_ICON_IDS.has(iconId)) {
    throw new BlueprintParseError(`workspace.iconId "${iconId}" is not in WORKSPACE_ICON_OPTIONS`);
  }
  const colorId = reqString(ws, 'colorId', 'workspace');
  if (!VALID_COLOR_IDS.has(colorId)) {
    throw new BlueprintParseError(
      `workspace.colorId "${colorId}" is not in WORKSPACE_COLOR_OPTIONS`,
    );
  }
  if (!Array.isArray(root.lists)) {
    throw new BlueprintParseError('blueprint.lists must be an array');
  }
  if (!Array.isArray(root.cards) || root.cards.length === 0) {
    throw new BlueprintParseError('blueprint.cards must be a non-empty array');
  }
  const cards = root.cards.map((card, i) => parseCard(card, i));
  const seenKeys = new Set<string>();
  for (const card of cards) {
    if (seenKeys.has(card.key)) {
      throw new BlueprintParseError(`duplicate card key "${card.key}"`);
    }
    seenKeys.add(card.key);
  }
  const org = parseOrg(root.org);
  return {
    id,
    ...(org !== undefined ? { org } : {}),
    workspace: {
      name: reqString(ws, 'name', 'workspace'),
      subtitle: reqString(ws, 'subtitle', 'workspace'),
      intro: typeof ws.intro === 'string' ? ws.intro : '',
      iconId,
      colorId,
      ...(ws.phil_placeholder !== undefined
        ? { phil_placeholder: optString(ws, 'phil_placeholder', 'workspace') }
        : {}),
    },
    lists: root.lists.map((list, i) => parseList(list, i)),
    cards,
  };
}

export function safeParseBlueprint(
  raw: unknown,
): { ok: true; blueprint: WorkspaceBlueprint } | { ok: false; error: string } {
  try {
    return { ok: true, blueprint: parseBlueprint(raw) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid workspace blueprint',
    };
  }
}
