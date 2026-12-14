/**
 * One place, opened from a shaded country: its six readings, who works
 * there, and what is missing, all from the verbs. A tile with no row reads
 * "No data yet" with the verb's reason; the organizations come declared
 * areas first; public records are named as not read, never counted as zero.
 */
import { WORLD_LENS_OPTIONS, type WorldLensCode } from './worldLensCatalog';
import { formatWorldLensValue } from './worldLensRamp';
import { callWorldLens, parseIndicatorRow, type WorldLensCall } from './worldLensRead';
import { cameraFromBbox, type AskAnswer, type AskResponder } from './worldLensAsk';

/** What a click on the fill layer knows: the tileset's own id, name and subregion. */
export type WorldLensPlaceRef = { id: string; name: string; region: string | null };

export type PlaceTile = {
  code: WorldLensCode;
  label: string;
  /** The printed value, null for a gap. */
  value: string | null;
  /** "World Bank, 2022" or the gap's reason. */
  note: string;
};

export type PlaceReport = {
  place: WorldLensPlaceRef;
  tiles: PlaceTile[];
  orgs: AskResponder[];
  declaredPlaceIds: string[];
  gapSentence: string;
  receipts: string[];
  camera: AskAnswer['camera'];
};

type Call = typeof callWorldLens;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function receiptOf(call: WorldLensCall): string | null {
  const r = call.data.receipt;
  return isRecord(r) && typeof r.line === 'string' ? r.line : null;
}

function tileOf(code: WorldLensCode, call: WorldLensCall): PlaceTile {
  const option = WORLD_LENS_OPTIONS.find((o) => o.code === code);
  const label = option?.label ?? code;
  const first = Array.isArray(call.data.readings) ? call.data.readings[0] : null;
  const row = parseIndicatorRow(first);
  if (row && option) {
    const value = option.invertPercent ? 100 - row.value : row.value;
    return {
      code,
      label,
      value: formatWorldLensValue(value, option),
      note: `${option.sourceLabel ?? row.source}, ${row.year}`,
    };
  }
  const reason = isRecord(first) && typeof first.note === 'string' ? first.note : null;
  return {
    code,
    label,
    value: null,
    note: reason ?? call.error ?? option?.definition ?? 'No source.',
  };
}

/** The six tiles for one place, in panel order. */
export async function loadPlaceTiles(
  placeId: string,
  call: Call = callWorldLens,
): Promise<{ tiles: PlaceTile[]; receipts: string[] }> {
  const calls = await Promise.all(
    WORLD_LENS_OPTIONS.map((o) => call('world_indicator', { code: o.code, places: placeId })),
  );
  return {
    tiles: WORLD_LENS_OPTIONS.map((o, i) => tileOf(o.code, calls[i])),
    receipts: calls.map(receiptOf).filter((l): l is string => l !== null),
  };
}

function orgsOf(
  call: WorldLensCall,
  placeName: string,
): { orgs: AskResponder[]; declaredPlaceIds: string[] } {
  const raw = call.data.organizations;
  const orgs: AskResponder[] = [];
  const declared = new Set<string>();
  if (Array.isArray(raw)) {
    for (const o of raw) {
      if (!isRecord(o) || typeof o.nonprofitId !== 'string' || typeof o.name !== 'string') continue;
      const city = typeof o.city === 'string' ? o.city : null;
      orgs.push({
        id: o.nonprofitId,
        name: o.name,
        category: typeof o.category === 'string' ? o.category : null,
        place: [city, placeName].filter(Boolean).join(', '),
        basis: o.basis === 'declared' ? 'declared' : 'located',
      });
      const g = o.geometry;
      if (isRecord(g) && g.kind === 'admin' && Array.isArray(g.placeIds)) {
        for (const id of g.placeIds) if (typeof id === 'string') declared.add(id);
      }
    }
  }
  orgs.sort((a, b) => (a.basis === b.basis ? 0 : a.basis === 'declared' ? -1 : 1));
  return { orgs, declaredPlaceIds: Array.from(declared) };
}

export function gapSentence(tiles: PlaceTile[], orgs: AskResponder[]): string {
  const missing = tiles.filter((t) => t.value === null).map((t) => t.label.toLowerCase());
  const data =
    missing.length === 0
      ? 'Every lens has a reading here.'
      : `No reading yet for ${missing.join(', ')}.`;
  const declared = orgs.filter((o) => o.basis === 'declared').length;
  const who =
    orgs.length === 0
      ? 'No organization on Mind Light has declared or located work here yet.'
      : `${orgs.length} on Mind Light, ${declared} by areas they declared${declared === 0 ? '; nobody has declared this place as a service area' : ''}.`;
  return `${data} ${who}`;
}

export async function loadPlaceReport(
  place: WorldLensPlaceRef,
  call: Call = callWorldLens,
): Promise<{ report: PlaceReport | null; error: Error | null }> {
  const [tilesResult, who, focus] = await Promise.all([
    loadPlaceTiles(place.id, call),
    call('world_who_works_here', { place: place.id, limit: 20 }),
    call('map_focus', { places: place.id }),
  ]);
  if (!who.ok && !focus.ok)
    return {
      report: null,
      error: new Error(who.error ?? focus.error ?? 'The World Lens refused.'),
    };
  const { orgs, declaredPlaceIds } = orgsOf(who, place.name);
  const receipts = [...tilesResult.receipts, receiptOf(who), receiptOf(focus)].filter(
    (l): l is string => l !== null,
  );
  return {
    report: {
      place,
      tiles: tilesResult.tiles,
      orgs,
      declaredPlaceIds,
      gapSentence: gapSentence(tilesResult.tiles, orgs),
      receipts,
      camera: focus.ok ? cameraFromBbox(focus.data.bbox) : null,
    },
    error: null,
  };
}
