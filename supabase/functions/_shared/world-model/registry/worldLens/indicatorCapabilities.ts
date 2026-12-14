/**
 * The indicator verbs of the World Lens: `world_indicator`, `world_rank` and
 * `world_places_where`.
 *
 * Named with underscores because the MCP tool name grammar
 * (`adapters/mcp.ts`, `^[a-zA-Z0-9_-]{1,128}$`) has no dot in it, and the
 * registry promises every capability can be served to an outside agent as is.
 * The verb family is still "world.*" in prose and in the `world-lens` tag.
 *
 * Every answer traces to a publisher's row or says why it cannot:
 *
 *   - a lens with no source (homelessness) answers `no_source` for every place
 *     and never consults a source, because there is none to consult;
 *   - a lens whose publisher is not wired in this build answers `no_data`
 *     naming the publisher, which is the WL-02 adapter cell's job to close;
 *   - a hole in a wired source stays a hole, as the source reported it.
 *
 * Public scope: the Discovery Map is anonymous, and a global indicator is not
 * about any organization.
 *
 * No `any`. No em dashes.
 */

import {
  INDICATOR_CODES,
  type Indicator,
  type IndicatorCode,
  type IndicatorGap,
  type IndicatorReading,
  isIndicatorCode,
  isIndicatorGap,
} from '../../domain/indicator.ts';
import { normalizePlaceId, type PlaceAdminLevel, type PlaceId } from '../../domain/place.ts';
import type { Capability, CapabilityHandler, CapabilityResult } from '../types.ts';
import { clampLimit } from '../helpers.ts';
import { bindingFor, type IndicatorBinding } from './indicatorCatalog.ts';
import { type WorldIndicatorSource, worldLensSources } from './sources.ts';
import { worldLensReceipt } from './receipt.ts';

const MAX_PLACES = 50;
// 300 so the map can shade every country in one read (217 at the World Bank).
const MAX_RANK = 300;
const UNKNOWN_CODE = `Unknown indicator. Use one of ${INDICATOR_CODES.join(', ')}.`;

type Resolved =
  | { ok: true; binding: IndicatorBinding; source: WorldIndicatorSource }
  | { ok: false; binding: IndicatorBinding; gap: Omit<IndicatorGap, 'placeId'> };

/** The binding and its wired source, or the gap every place will carry. */
function resolveSource(code: IndicatorCode): Resolved {
  const binding = bindingFor(code);
  if (!binding.source) {
    return {
      ok: false,
      binding,
      gap: {
        code,
        label: binding.label,
        reason: 'no_source',
        source: null,
        note: binding.definition,
      },
    };
  }
  const source = worldLensSources().indicators[binding.source];
  if (!source) {
    return {
      ok: false,
      binding,
      gap: {
        code,
        label: binding.label,
        reason: 'no_data',
        source: binding.source,
        note: `${binding.source} is not wired in this build, so nothing was read.`,
      },
    };
  }
  return { ok: true, binding, source };
}

function codeArg(value: unknown): IndicatorCode | null {
  return isIndicatorCode(value) ? value : null;
}

function yearArg(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 1900 && value < 2200
    ? value
    : null;
}

function adminLevelArg(value: unknown): PlaceAdminLevel {
  return value === 1 || value === 2 ? value : 0;
}

/**
 * Place ids arrive as one string, "NER, KEN NE001", because Phil's tool input
 * contract (tests/phil-tool-input-contract.test.ts) admits no array
 * parameter: a schema cannot say how two ids relate, so the model is given a
 * list it already knows how to write. An array is still accepted from code.
 */
export function placeIdsArg(value: unknown): { ids: PlaceId[]; rejected: string[] } {
  const ids: PlaceId[] = [];
  const rejected: string[] = [];
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\s,;]+/).filter(Boolean)
      : [];
  for (const raw of list.slice(0, MAX_PLACES)) {
    const id = normalizePlaceId(raw);
    if (id) ids.push(id);
    else rejected.push(String(raw));
  }
  return { ids, rejected };
}

function summarize(binding: IndicatorBinding, readings: IndicatorReading[], asOf: string) {
  const values = readings.filter((r): r is Indicator => !isIndicatorGap(r));
  const years = values.map((r) => r.year);
  return {
    data: {
      code: binding.code,
      label: binding.label,
      unit: binding.unit,
      source: binding.source,
      seriesCode: binding.seriesCode,
      sourceUrl: binding.sourceUrl,
      year: years.length ? Math.max(...years) : null,
      count: values.length,
      gaps: readings.length - values.length,
      readings,
    },
    provenance: { source: binding.source ?? 'no_source', asOf },
  };
}

// ─── world_indicator ────────────────────────────────────────────────────

const worldIndicatorHandler: CapabilityHandler = async (args) => {
  const code = codeArg(args.code);
  if (!code) return { ok: false, error: UNKNOWN_CODE };
  const { ids, rejected } = placeIdsArg(args.places);
  if (ids.length === 0) {
    return {
      ok: false,
      error: 'No valid place ids. Pass ISO-3 codes (NER) or OCHA p-codes (NE001).',
    };
  }
  const year = yearArg(args.year);
  const asOf = new Date().toISOString();
  const resolved = resolveSource(code);

  const readings: IndicatorReading[] = resolved.ok
    ? await resolved.source.read({ code, placeIds: ids, year })
    : ids.map((placeId) => ({ ...resolved.gap, placeId }));
  const summary = summarize(resolved.binding, readings, asOf);
  const data = { ...summary.data, rejectedPlaceIds: rejected };
  return {
    ok: true,
    data: {
      ...data,
      receipt: worldLensReceipt('world_indicator', data, summary.provenance.source),
    },
    provenance: summary.provenance,
  };
};

const worldIndicator: Capability = {
  name: 'world_indicator',
  description:
    'Use when the user asks how a country or region measures on a global social indicator: ' +
    'poverty, homelessness, children out of school, girls finishing primary school, adult literacy, ' +
    'births per woman. Returns one reading per place with source, seriesCode, year, value and rowRef, ' +
    'or a gap saying no_source or no_data. Never returns a number without a source row. ' +
    'Do NOT use for facts about one nonprofit (use get_nonprofit_profile).',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description:
          'The indicator, one of the listed codes. When the user names no place, call ' +
          'world_rank or world_places_where instead.',
        enum: [...INDICATOR_CODES],
      },
      places: {
        type: 'string',
        description:
          'ISO-3 country codes or OCHA p-codes, comma separated, up to 50 (e.g. "NER, KEN"). ' +
          'Call map_focus with a country name to confirm its code, or take ids from ' +
          'world_places_where.',
      },
      year: {
        type: 'integer',
        description: 'A specific year (1960-2100). Omit for the latest available.',
        minimum: 1960,
        maximum: 2100,
      },
    },
    required: ['code', 'places'],
  },
  output: {
    type: 'object',
    description: 'Readings per place, each with its source row, or a gap with its reason.',
    fields: { count: { type: 'number' }, year: { type: 'number' }, readings: { type: 'array' } },
  },
  preconditions: { requiredEntities: [], requiresAuth: false },
  handler: worldIndicatorHandler,
  tags: ['world-lens', 'map', 'discovery'],
};

// ─── world_rank and world_places_where share one series read ────────────

type Series = {
  resolved: Resolved;
  rows: Indicator[];
  adminLevel: PlaceAdminLevel;
  year: number | null;
};

async function readSeries(code: IndicatorCode, args: Record<string, unknown>): Promise<Series> {
  const adminLevel = adminLevelArg(args.adminLevel);
  const year = yearArg(args.year);
  const resolved = resolveSource(code);
  const rows = resolved.ok ? await resolved.source.readAll(code, adminLevel, year) : [];
  return { resolved, rows, adminLevel, year };
}

function seriesResult(
  verb: string,
  resolved: Resolved,
  rows: Indicator[],
  extra: Record<string, unknown>,
): CapabilityResult {
  const summary = summarize(resolved.binding, rows, new Date().toISOString());
  const data = {
    ...summary.data,
    ...extra,
    // The reason the list is empty travels with it. An empty list with no
    // reason reads as "nowhere qualifies", which is a different claim.
    unavailableReason: resolved.ok ? null : resolved.gap.note,
    gapReason: resolved.ok ? null : resolved.gap.reason,
  };
  return {
    ok: true,
    data: { ...data, receipt: worldLensReceipt(verb, data, summary.provenance.source) },
    provenance: summary.provenance,
  };
}

const worldRankHandler: CapabilityHandler = async (args) => {
  const code = codeArg(args.code);
  if (!code) return { ok: false, error: UNKNOWN_CODE };
  const order = args.order === 'lowest' ? 'lowest' : 'highest';
  const limit = clampLimit(args.limit, 1, MAX_RANK, 10);
  const { resolved, rows, adminLevel, year } = await readSeries(code, args);
  const sorted = [...rows].sort((a, b) =>
    order === 'highest' ? b.value - a.value : a.value - b.value,
  );
  return seriesResult('world_rank', resolved, sorted.slice(0, limit), {
    order,
    limit,
    adminLevel,
    requestedYear: year,
  });
};

const worldRank: Capability = {
  name: 'world_rank',
  description:
    'Use when the user asks which countries or regions are highest or lowest on a global indicator ' +
    '("where is poverty worst", "which countries have the lowest literacy"). Returns places ordered by ' +
    'value, each with its source row. Do NOT use for a single named place (use world_indicator).',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description:
          'The indicator, one of the listed codes. For one named place call world_indicator.',
        enum: [...INDICATOR_CODES],
      },
      order: {
        type: 'string',
        description: 'highest (default) or lowest.',
        enum: ['highest', 'lowest'],
      },
      limit: {
        type: 'integer',
        description: 'Places to return (1-300). Default 10; 300 reads the whole world.',
        minimum: 1,
        maximum: MAX_RANK,
      },
      adminLevel: {
        type: 'integer',
        description: '0 countries (default), 1 or 2 for sub-national units.',
        minimum: 0,
        maximum: 2,
      },
      year: {
        type: 'integer',
        description: 'A specific year (1960-2100). Omit for the latest available.',
        minimum: 1960,
        maximum: 2100,
      },
    },
    required: ['code'],
  },
  output: {
    type: 'object',
    description: 'Places ordered by the indicator, with source rows.',
    fields: { count: { type: 'number' }, readings: { type: 'array' } },
  },
  preconditions: { requiredEntities: [], requiresAuth: false },
  handler: worldRankHandler,
  tags: ['world-lens', 'map', 'discovery'],
};

const worldPlacesWhereHandler: CapabilityHandler = async (args) => {
  const code = codeArg(args.code);
  if (!code) return { ok: false, error: UNKNOWN_CODE };
  const threshold =
    typeof args.threshold === 'number' && Number.isFinite(args.threshold) ? args.threshold : null;
  if (threshold === null) return { ok: false, error: 'threshold must be a number.' };
  const op = args.op === 'above' ? 'above' : 'below';
  const { resolved, rows, adminLevel, year } = await readSeries(code, args);
  const matched = rows
    .filter((r) => (op === 'below' ? r.value < threshold : r.value > threshold))
    .sort((a, b) => (op === 'below' ? a.value - b.value : b.value - a.value))
    .slice(0, MAX_RANK);
  return seriesResult('world_places_where', resolved, matched, {
    op,
    threshold,
    adminLevel,
    requestedYear: year,
    placeIds: matched.map((r) => r.placeId),
  });
};

const worldPlacesWhere: Capability = {
  name: 'world_places_where',
  description:
    'Use when the user asks where an indicator is below or above a level ("countries where fewer than ' +
    'half of girls finish primary school"). Returns the matching places and their ids, so the map can ' +
    'focus on them with map_focus. Each reading carries its source row.',
  access: 'read',
  scope: 'public',
  domain: 'discovery',
  input: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description:
          'The indicator, one of the listed codes. Call world_rank first to see the range of ' +
          'values before choosing a threshold.',
        enum: [...INDICATOR_CODES],
      },
      op: { type: 'string', description: 'below (default) or above.', enum: ['below', 'above'] },
      threshold: {
        type: 'number',
        description:
          'The level in the indicator unit: percent (0-100) for most lenses, births per woman ' +
          'for fertility. Call world_rank to see the range of values first.',
        minimum: 0,
        maximum: 100000,
      },
      adminLevel: {
        type: 'integer',
        description: '0 countries (default), 1 or 2 for sub-national units.',
        minimum: 0,
        maximum: 2,
      },
      year: {
        type: 'integer',
        description: 'A specific year (1960-2100). Omit for the latest available.',
        minimum: 1960,
        maximum: 2100,
      },
    },
    required: ['code', 'threshold'],
  },
  output: {
    type: 'object',
    description: 'Places matching the threshold, with ids for map_focus.',
    fields: {
      count: { type: 'number' },
      placeIds: { type: 'array' },
      readings: { type: 'array' },
    },
  },
  preconditions: { requiredEntities: [], requiresAuth: false },
  handler: worldPlacesWhereHandler,
  tags: ['world-lens', 'map', 'discovery'],
};

export const WORLD_INDICATOR_CAPABILITIES: readonly Capability[] = Object.freeze([
  worldIndicator,
  worldRank,
  worldPlacesWhere,
]);
