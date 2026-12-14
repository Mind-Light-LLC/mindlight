/**
 * Answer a World Lens question from the verbs alone: run the plan the intent
 * names, then say what the rows say. Every sentence here is built from a
 * verb result, every number from a reading with a rowRef, and "How I got
 * this" is the verbs' own receipt lines. Nothing is written that a row does
 * not back; a gap is named, never filled.
 */
import { formatWorldLensValue } from './worldLensRamp';
import { worldLensOption } from './worldLensCatalog';
import type { WorldLensIntent } from './worldLensIntent';
import {
  callWorldLens,
  parseIndicatorRow,
  type WorldLensCall,
  type WorldLensIndicatorRow,
} from './worldLensRead';

export type AskResponder = {
  id: string;
  name: string;
  category: string | null;
  place: string;
  basis: 'declared' | 'located';
};

export type AskAnswer = {
  question: string;
  headline: string;
  body: string;
  placeNames: string[];
  camera: { center: [number, number]; zoom: number } | null;
  responders: AskResponder[];
  moreCount: number;
  publicRecords: string;
  receipts: string[];
  gaps: string[];
  followUps: string[];
};

type Call = typeof callWorldLens;
type Place = { id: string; name: string };

const MAX_RESPONDERS = 4;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function receiptOf(call: WorldLensCall): string | null {
  const r = call.data.receipt;
  return isRecord(r) && typeof r.line === 'string' ? r.line : null;
}

function rowsOf(call: WorldLensCall): WorldLensIndicatorRow[] {
  const readings = call.data.readings;
  if (!Array.isArray(readings)) return [];
  return readings.map(parseIndicatorRow).filter((r): r is WorldLensIndicatorRow => r !== null);
}

function placesOf(call: WorldLensCall): Place[] {
  const places = call.data.places;
  if (!Array.isArray(places)) return [];
  return places
    .filter(isRecord)
    .filter((p) => typeof p.id === 'string' && typeof p.name === 'string')
    .map((p) => ({ id: p.id as string, name: p.name as string }));
}

/** A camera from a `map_focus` bbox: its centre, zoomed so the span fills the screen. */
export function cameraFromBbox(bbox: unknown): AskAnswer['camera'] {
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every((n) => typeof n === 'number')) {
    return null;
  }
  const [west, south, east, north] = bbox as [number, number, number, number];
  const span = Math.max(north - south, east - west);
  const zoom = span <= 2 ? 7 : span <= 6 ? 5.4 : span <= 20 ? 3.8 : span <= 60 ? 2.6 : 1.8;
  return { center: [(west + east) / 2, (south + north) / 2], zoom };
}

function respondersOf(call: WorldLensCall): AskResponder[] {
  const orgs = call.data.organizations;
  if (!Array.isArray(orgs)) return [];
  const placeName =
    isRecord(call.data.place) && typeof call.data.place.name === 'string'
      ? call.data.place.name
      : '';
  return orgs.filter(isRecord).flatMap((o) => {
    if (typeof o.nonprofitId !== 'string' || typeof o.name !== 'string') return [];
    const city = typeof o.city === 'string' ? o.city : null;
    return [
      {
        id: o.nonprofitId,
        name: o.name,
        category: typeof o.category === 'string' ? o.category : null,
        place: [city, placeName].filter(Boolean).join(', '),
        basis: o.basis === 'declared' ? 'declared' : 'located',
      } as AskResponder,
    ];
  });
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

async function whoWorksIn(places: Place[], cause: string | null, call: Call) {
  const calls = await Promise.all(
    places
      .slice(0, 5)
      .map((p) =>
        call('world_who_works_here', { place: p.id, limit: 10, ...(cause ? { cause } : {}) }),
      ),
  );
  const seen = new Set<string>();
  const responders: AskResponder[] = [];
  for (const c of calls) {
    for (const r of respondersOf(c))
      if (!seen.has(r.id)) {
        seen.add(r.id);
        responders.push(r);
      }
  }
  responders.sort((a, b) => (a.basis === b.basis ? 0 : a.basis === 'declared' ? -1 : 1));
  return { responders, calls };
}

function presenceSentence(responders: AskResponder[], names: string[]): string {
  const where = names.length === 1 ? names[0] : `these ${names.length} countries`;
  if (responders.length === 0) {
    return `No organizations on Mind Light have declared or located work in ${where} yet.`;
  }
  const declared = responders.filter((r) => r.basis === 'declared').length;
  const by = declared > 0 ? `, ${declared} by areas they declared themselves` : '';
  return `${responders.length} ${responders.length === 1 ? 'organization' : 'organizations'} on Mind Light work in ${where}${by}.`;
}

export async function askWorldLens(
  question: string,
  intent: WorldLensIntent,
  call: Call = callWorldLens,
): Promise<{ answer: AskAnswer | null; error: Error | null }> {
  const receipts: string[] = [];
  const gaps: string[] = [];
  const note = (c: WorldLensCall) => {
    const line = receiptOf(c);
    if (line) receipts.push(line);
    const reason = c.data.unavailableReason;
    if (typeof reason === 'string') gaps.push(reason);
    const count = c.data.gaps;
    if (typeof count === 'number' && count > 0)
      gaps.push(`No data for ${count} ${count === 1 ? 'place' : 'places'}; left unshaded.`);
  };

  let places: Place[] = [];
  let rows: WorldLensIndicatorRow[] = [];
  let headline = '';
  let focus: WorldLensCall | null = null;
  let cause: string | null = null;

  if (intent.kind === 'rank' || intent.kind === 'where') {
    const option = worldLensOption(intent.code);
    const series =
      intent.kind === 'rank'
        ? await call('world_rank', { code: intent.code, order: intent.order, limit: intent.limit })
        : await call('world_places_where', {
            code: intent.code,
            op: intent.op,
            threshold: intent.threshold,
          });
    if (!series.ok)
      return { answer: null, error: new Error(series.error ?? 'The World Lens refused.') };
    note(series);
    rows = rowsOf(series).slice(0, 5);
    if (rows.length === 0) {
      headline =
        intent.kind === 'where'
          ? `No country on record has ${option.label.toLowerCase()} ${intent.op} ${formatWorldLensValue(intent.threshold, option)}.`
          : `No readings yet for ${option.label.toLowerCase()}.`;
    } else {
      focus = await call('map_focus', { places: rows.map((r) => r.placeId).join(',') });
      note(focus);
      places = placesOf(focus);
      const byId = new Map(places.map((p) => [p.id, p.name]));
      const names = rows.map((r) => byId.get(r.placeId) ?? r.placeId);
      const values = rows.map((r) => r.value);
      const lo = formatWorldLensValue(Math.min(...values), option);
      const hi = formatWorldLensValue(Math.max(...values), option);
      const year = Math.max(...rows.map((r) => r.year));
      const edge =
        intent.kind === 'rank'
          ? intent.order === 'lowest'
            ? 'lowest'
            : 'highest'
          : `${intent.op} ${formatWorldLensValue(intent.threshold, option)}`;
      headline = `${option.label} is ${edge} in ${joinNames(names)}: ${lo === hi ? lo : `${lo} to ${hi}`} (${option.sourceLabel ?? 'no source'}, ${year}).`;
      places = rows.map((r) => ({ id: r.placeId, name: byId.get(r.placeId) ?? r.placeId }));
    }
  } else {
    focus = await call('map_focus', { places: intent.place });
    if (!focus.ok)
      return { answer: null, error: new Error(focus.error ?? `Unknown place "${intent.place}".`) };
    note(focus);
    places = placesOf(focus);
    const name = places[0]?.name ?? intent.place;
    if (intent.kind === 'indicator') {
      const option = worldLensOption(intent.code);
      const reading = await call('world_indicator', {
        code: intent.code,
        places: places.map((p) => p.id).join(','),
      });
      note(reading);
      const row = rowsOf(reading)[0];
      headline = row
        ? `${name}: ${formatWorldLensValue(row.value, option)} ${option.label.toLowerCase()} (${option.sourceLabel ?? 'no source'}, ${row.year}).`
        : `No data yet for ${option.label.toLowerCase()} in ${name}.`;
    } else {
      cause = intent.cause;
      headline = `Who is working in ${name}${cause ? ` on ${cause.toLowerCase()}` : ''}.`;
    }
  }

  const { responders, calls } = await whoWorksIn(places, cause, call);
  const names = places.map((p) => p.name);
  for (const c of calls) note(c);
  const failed = calls.filter((c) => !c.ok).length;
  if (failed > 0) {
    gaps.push(
      `${failed} ${failed === 1 ? 'place' : 'places'} could not be read for organizations.`,
    );
  }
  const moved = focus?.ok && focus.data.action === 'fitBounds';
  const body = `${moved ? 'I moved the map there. ' : ''}${presenceSentence(responders, names)} Public records (OCHA 3W, IATI) are not read yet.`;
  const first = names[0];
  const followUps = first
    ? [`Who is working in ${first}?`, `Where is poverty highest?`, `Births per woman in ${first}`]
    : [`Where is poverty highest?`];

  return {
    answer: {
      question,
      headline,
      body,
      placeNames: names,
      camera: focus?.ok ? cameraFromBbox(focus.data.bbox) : null,
      responders: responders.slice(0, MAX_RESPONDERS),
      moreCount: Math.max(0, responders.length - MAX_RESPONDERS),
      publicRecords: 'OCHA 3W and IATI are not read in this build.',
      receipts,
      gaps,
      followUps,
    },
    error: null,
  };
}
