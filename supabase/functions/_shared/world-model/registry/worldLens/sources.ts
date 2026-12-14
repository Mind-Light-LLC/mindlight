/**
 * The seams the World Lens verbs read through, and the honest defaults.
 *
 * Three sources, three interfaces, none of them ours:
 *
 *   - `WorldPlaceIndex`: id or name to a Place (ISO-3 or p-code, name, bbox).
 *   - `WorldIndicatorSource`: one publisher (World Bank, UNICEF, UN WPP, HDX
 *     HAPI), keyed by `IndicatorSourceId`, answering readings per place and
 *     the whole series at one admin level for rank and threshold questions.
 *   - `OrgPresenceSource`: who has DECLARED they work in a place, from the
 *     organization's own record, never inferred from an address.
 *
 * The defaults here are deliberately empty. A verb asked against them says
 * "no data yet" or "unknown place" with the reason, which is the truthful
 * answer until the adapter cell (WL-02) wires the publishers in through
 * `configureWorldLensSources`. Nothing in this file fabricates a number, a
 * box, or a footprint.
 *
 * No `any`. No em dashes.
 */

import type {
  Indicator,
  IndicatorCode,
  IndicatorReading,
  IndicatorSourceId,
} from '../../domain/indicator.ts';
import type { Place, PlaceAdminLevel, PlaceId } from '../../domain/place.ts';
import type { CapabilityContext } from '../types.ts';

export type IndicatorQuery = {
  code: IndicatorCode;
  placeIds: PlaceId[];
  /** A specific year, or null for the latest the source holds per place. */
  year: number | null;
};

export interface WorldIndicatorSource {
  readonly id: IndicatorSourceId;
  /** One reading per requested place, in request order. A hole is an `IndicatorGap`. */
  read(query: IndicatorQuery): Promise<IndicatorReading[]>;
  /** The latest reading for every place the source covers at one admin level. */
  readAll(
    code: IndicatorCode,
    adminLevel: PlaceAdminLevel,
    year: number | null,
  ): Promise<Indicator[]>;
}

export interface WorldPlaceIndex {
  /** By exact id (ISO-3 or p-code). */
  byId(id: PlaceId): Promise<Place | null>;
  /** By id or by name, case-insensitively. Null when nothing matches. */
  resolve(query: string): Promise<Place | null>;
}

/** How an organization is drawn: its declared admin units, or its one address pin. */
export type OrgGeometry =
  { kind: 'admin'; placeIds: PlaceId[] } | { kind: 'pin'; latitude: number; longitude: number };

export type WorkingOrg = {
  nonprofitId: string;
  name: string;
  category: string | null;
  city: string | null;
  state: string | null;
  verificationStatus: string | null;
  /** Null when the organization has neither declared areas nor coordinates. */
  geometry: OrgGeometry | null;
  /** `declared` came from service areas the org wrote down; `located` from its address. */
  basis: 'declared' | 'located';
};

export type PresenceQuery = {
  place: Place;
  /** Optional cause or category filter, matched exactly against the org's category. */
  cause: string | null;
  limit: number;
};

export interface OrgPresenceSource {
  whoWorksHere(query: PresenceQuery, ctx: CapabilityContext): Promise<WorkingOrg[]>;
}

export type WorldLensSources = {
  places: WorldPlaceIndex;
  indicators: Partial<Record<IndicatorSourceId, WorldIndicatorSource>>;
  presence: OrgPresenceSource;
};

/** Knows no places. Every lookup is null, and the verbs say so. */
export const EMPTY_PLACE_INDEX: WorldPlaceIndex = {
  byId: () => Promise.resolve(null),
  resolve: () => Promise.resolve(null),
};

/** Knows no organizations. The default until a presence reader is wired. */
export const EMPTY_PRESENCE: OrgPresenceSource = {
  whoWorksHere: () => Promise.resolve([]),
};

/**
 * A place index over a fixed list, for tests and for the seed the layer cell
 * ships. Names match case-insensitively on the whole string only; "Niger" must
 * not resolve to Nigeria.
 */
export function placeIndexFrom(places: readonly Place[]): WorldPlaceIndex {
  const byId = new Map(places.map((p) => [p.id, p]));
  const byName = new Map(places.map((p) => [p.name.trim().toLowerCase(), p]));
  return {
    byId: (id) => Promise.resolve(byId.get(id) ?? null),
    resolve: (query) => {
      const q = query.trim();
      if (!q) return Promise.resolve(null);
      return Promise.resolve(byId.get(q.toUpperCase()) ?? byName.get(q.toLowerCase()) ?? null);
    },
  };
}

let current: WorldLensSources = {
  places: EMPTY_PLACE_INDEX,
  indicators: {},
  presence: EMPTY_PRESENCE,
};

/** Replace any of the three seams. Called once at boot by the adapter cell, and by tests. */
export function configureWorldLensSources(next: Partial<WorldLensSources>): void {
  current = {
    places: next.places ?? current.places,
    indicators: next.indicators ?? current.indicators,
    presence: next.presence ?? current.presence,
  };
}

/** Back to the empty defaults. Tests call this so one case cannot leak into the next. */
export function resetWorldLensSources(): void {
  current = { places: EMPTY_PLACE_INDEX, indicators: {}, presence: EMPTY_PRESENCE };
}

export function worldLensSources(): WorldLensSources {
  return current;
}
