/**
 * Platform entity registry (Edge / Deno runtime).
 *
 * Single source of truth mapping every World Model EntityClass to its Product
 * Contract object, backing table, Phil v3 citation kinds, NCM v1 canonical
 * objects, record-access gate, and home dashboard surface.
 *
 * Pure data plus pure lookups. No I/O, no `any`, no em dashes.
 */

import type { EntityClass } from '../world-model/domain/snapshot.ts';
import type { PhilV3CitationKind } from '../philV3/citation.ts';
import type { PlatformEntity, ProductObjectId } from './entityTypes.ts';

export const PLATFORM_ENTITIES: readonly PlatformEntity[] = Object.freeze([
  {
    id: 'organization',
    productObject: 'org_record',
    table: 'nonprofits',
    primaryKey: 'id',
    amountColumns: ['annual_budget'],
    citationKind: 'nonprofit',
    legacyCitationKinds: ['ledger'],
    ncmObjects: ['organization'],
    recordKind: null,
    capabilityDomain: 'organization',
    homeSurfaceId: 'home',
    fallbackSurfaceLabel: 'Home',
    trailPrefixes: [],
  },
  {
    id: 'programs',
    productObject: 'programs',
    table: 'nonprofit_programs',
    primaryKey: 'id',
    amountColumns: ['budget'],
    citationKind: 'program',
    legacyCitationKinds: ['outcome'],
    ncmObjects: ['service_delivery', 'inventory_flow'],
    recordKind: null,
    capabilityDomain: 'programs',
    homeSurfaceId: 'programs',
    fallbackSurfaceLabel: 'Programs',
    trailPrefixes: [],
  },
  {
    id: 'grants',
    productObject: 'grants',
    table: 'nonprofit_grants',
    primaryKey: 'id',
    amountColumns: ['amount_requested', 'amount_awarded'],
    citationKind: 'grant',
    legacyCitationKinds: ['grant_allocation', 'past_answer'],
    ncmObjects: ['grant'],
    recordKind: null,
    capabilityDomain: 'grants',
    homeSurfaceId: 'grants',
    fallbackSurfaceLabel: 'Grants',
    trailPrefixes: [],
  },
  {
    id: 'grant_applications',
    productObject: 'grants',
    table: 'nonprofit_grant_applications',
    primaryKey: 'id',
    amountColumns: ['amount_requested', 'award_amount'],
    citationKind: 'grant_application',
    legacyCitationKinds: [],
    ncmObjects: ['grant'],
    recordKind: null,
    capabilityDomain: 'grants',
    homeSurfaceId: 'grants',
    fallbackSurfaceLabel: 'Grants',
    trailPrefixes: [],
  },
  {
    id: 'opportunities',
    productObject: 'grants',
    table: 'grant_opportunities',
    primaryKey: 'id',
    amountColumns: ['amount_min', 'amount_max'],
    citationKind: 'opportunity',
    legacyCitationKinds: [],
    ncmObjects: [],
    recordKind: null,
    capabilityDomain: 'discovery',
    homeSurfaceId: 'grants',
    fallbackSurfaceLabel: 'Grants',
    trailPrefixes: [],
  },
  {
    id: 'funders',
    productObject: 'grants',
    table: 'foundation_profiles',
    primaryKey: 'id',
    amountColumns: ['total_giving', 'assets'],
    citationKind: 'foundation',
    legacyCitationKinds: [],
    ncmObjects: ['organization'],
    recordKind: null,
    capabilityDomain: 'discovery',
    homeSurfaceId: 'grants',
    fallbackSurfaceLabel: 'Grants',
    trailPrefixes: [],
  },
  {
    id: 'campaigns',
    productObject: 'programs',
    table: 'campaigns',
    primaryKey: 'id',
    amountColumns: ['goal_amount', 'raised_amount'],
    citationKind: 'campaign',
    legacyCitationKinds: [],
    ncmObjects: ['campaign'],
    recordKind: null,
    capabilityDomain: 'campaigns',
    homeSurfaceId: 'campaigns',
    fallbackSurfaceLabel: 'Campaigns',
    trailPrefixes: [],
  },
  {
    id: 'events',
    productObject: 'programs',
    table: 'events',
    primaryKey: 'id',
    amountColumns: ['goal_amount'],
    citationKind: 'event',
    legacyCitationKinds: [],
    ncmObjects: ['event', 'registration', 'auction_lot'],
    recordKind: null,
    capabilityDomain: 'events',
    homeSurfaceId: 'events',
    fallbackSurfaceLabel: 'Events',
    trailPrefixes: [],
  },
  {
    id: 'donations',
    productObject: 'donors_gifts',
    table: 'donations',
    primaryKey: 'id',
    amountColumns: ['amount', 'deductible_amount'],
    citationKind: 'donation',
    legacyCitationKinds: [],
    ncmObjects: ['person', 'gift', 'pledge', 'recurring_gift', 'engagement', 'note'],
    recordKind: 'donors',
    capabilityDomain: 'donors',
    homeSurfaceId: 'donors',
    fallbackSurfaceLabel: 'Donors',
    trailPrefixes: ['donation', 'gift', 'pledge', 'donor'],
  },
  {
    id: 'team',
    productObject: 'team_roles',
    table: 'staff',
    primaryKey: 'id',
    amountColumns: [],
    citationKind: 'team',
    legacyCitationKinds: [],
    ncmObjects: ['person', 'volunteer_shift'],
    recordKind: null,
    capabilityDomain: 'team',
    homeSurfaceId: 'team',
    fallbackSurfaceLabel: 'Team',
    trailPrefixes: ['volunteer'],
  },
  {
    id: 'financial_transactions',
    productObject: 'finance',
    table: 'financial_transactions',
    primaryKey: 'id',
    amountColumns: ['amount'],
    citationKind: 'transaction',
    legacyCitationKinds: ['financial', 'fund', 'budget'],
    ncmObjects: ['account', 'ledger_entry'],
    recordKind: 'finance',
    capabilityDomain: 'finance',
    homeSurfaceId: 'financials',
    fallbackSurfaceLabel: 'Finances',
    trailPrefixes: [
      'transaction',
      'expense',
      'fund',
      'budget',
      'payroll',
      'invoice',
      'ledger',
      'journal',
      'reconciliation',
    ],
  },
  {
    id: 'assertions',
    productObject: 'phil',
    table: 'phil_org_assertions',
    primaryKey: 'id',
    amountColumns: [],
    citationKind: 'assertion',
    legacyCitationKinds: ['chunk', 'sector', 'user', 'web', 'aggregate'],
    ncmObjects: [],
    recordKind: null,
    capabilityDomain: null,
    homeSurfaceId: 'phil',
    fallbackSurfaceLabel: 'Phil',
    trailPrefixes: [],
  },
]);

const BY_ID: ReadonlyMap<EntityClass, PlatformEntity> = new Map(
  PLATFORM_ENTITIES.map((entity) => [entity.id, entity]),
);

const BY_TABLE: ReadonlyMap<string, PlatformEntity> = new Map(
  PLATFORM_ENTITIES.map((entity) => [entity.table, entity]),
);

const BY_CITATION_KIND: ReadonlyMap<PhilV3CitationKind, PlatformEntity> = (() => {
  const map = new Map<PhilV3CitationKind, PlatformEntity>();
  for (const entity of PLATFORM_ENTITIES) {
    map.set(entity.citationKind, entity);
    for (const legacy of entity.legacyCitationKinds) {
      map.set(legacy, entity);
    }
  }
  return map;
})();

/** Resolve one entity by its World Model EntityClass id. Null when unknown. */
export function getEntity(id: EntityClass): PlatformEntity | null {
  return BY_ID.get(id) ?? null;
}

/** Resolve one entity by its database table name. Null when unknown. */
export function getEntityByTable(table: string): PlatformEntity | null {
  return BY_TABLE.get(table) ?? null;
}

/** Resolve one entity by primary or legacy Phil v3 citation kind. Null when unknown. */
export function getEntityByCitationKind(kind: PhilV3CitationKind): PlatformEntity | null {
  return BY_CITATION_KIND.get(kind) ?? null;
}

/** List all entities belonging to a given Product Contract object id. */
export function listEntitiesByProductObject(
  productObject: ProductObjectId,
): readonly PlatformEntity[] {
  return PLATFORM_ENTITIES.filter((entity) => entity.productObject === productObject);
}
