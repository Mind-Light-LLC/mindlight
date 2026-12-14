/**
 * Projections of the platform entity registry (Edge / Deno runtime).
 *
 * Feeds the consumers that previously hand-maintained parallel entity maps:
 *   1. Record-access gating (`philV3/access/recordKinds.ts`)
 *   2. Tool-to-surface provenance labels (`philV3/toolSurfaceMap.ts`)
 *
 * Pure functions over frozen data. No I/O, no `any`, no em dashes.
 */

import type { RecordKind } from '../../../../packages/access/mod.ts';
import type { EntityClass } from '../world-model/domain/snapshot.ts';
import { CONNECTOR_READ_CAPABILITY_NAMES } from '../world-model/registry/connectorReadCapabilities.ts';
import { WORKSPACE_ATLAS } from '../philV3/workspaceAtlas.ts';
import { getSurface } from './surfaceRegistry.ts';
import { getEntity, PLATFORM_ENTITIES } from './entityRegistry.ts';

/**
 * Maps capability domain -> RecordKind for entities where both are non-null.
 */
export function buildDomainRecordKindProjection(): Readonly<Record<string, RecordKind>> {
  const out: Record<string, RecordKind> = {};
  for (const entity of PLATFORM_ENTITIES) {
    if (entity.capabilityDomain !== null && entity.recordKind !== null) {
      out[entity.capabilityDomain] = entity.recordKind;
    }
  }
  return Object.freeze(out);
}

/**
 * Builds the ordered `[RegExp, RecordKind]` pairs used to classify Trail events
 * from `PLATFORM_ENTITIES`. Entities with an explicit `recordKind` appear first
 * in registry order, followed by sub-entity trail prefixes (volunteer -> volunteers).
 */
export function buildTrailPrefixProjection(): ReadonlyArray<readonly [RegExp, RecordKind]> {
  const direct: Array<readonly [RegExp, RecordKind]> = [];
  const subEntity: Array<readonly [RegExp, RecordKind]> = [];

  for (const entity of PLATFORM_ENTITIES) {
    if (entity.trailPrefixes.length === 0) continue;
    const pattern =
      entity.trailPrefixes.length === 1
        ? new RegExp(`^${entity.trailPrefixes[0]}\\.`)
        : new RegExp(`^(${entity.trailPrefixes.join('|')})\\.`);
    if (entity.recordKind !== null) {
      direct.push(Object.freeze([pattern, entity.recordKind] as const));
    } else {
      subEntity.push(Object.freeze([pattern, 'volunteers'] as const));
    }
  }

  return Object.freeze([...direct, ...subEntity]);
}

/**
 * Registry capabilities whose record-access kind differs from their domain default.
 */
export function buildCapabilityRecordKindOverrides(): Readonly<Record<string, RecordKind | null>> {
  return Object.freeze({
    list_volunteers: 'volunteers',
    get_integration_status: null,
  });
}

/**
 * Routed and specialist skills mapped to their governing RecordKind.
 */
export function buildSkillRecordKindProjection(): Readonly<Record<string, RecordKind>> {
  return Object.freeze({
    finance_health: 'finance',
    functional_expense: 'finance',
    grant_spend: 'finance',
    finance_coding_queue: 'finance',
    payroll_split: 'finance',
    expense_categorize: 'finance',
    transaction_match: 'finance',
    grant_budget: 'finance',
    donor_brief: 'donors',
    stewardship_draft: 'donors',
  });
}

/**
 * Specialist assist tools mapped to their governing RecordKind.
 */
export function buildToolRecordKindProjection(): Readonly<Record<string, RecordKind>> {
  return Object.freeze({
    get_finance_health: 'finance',
    get_functional_expense_split: 'finance',
    get_grant_spend: 'finance',
    list_uncoded_transactions: 'finance',
    stage_expense_category: 'finance',
  });
}

/**
 * Resolve the human dashboard surface label for an EntityClass via the live
 * workspace atlas, falling back to the surface registry and the entity's
 * literal fallback label.
 */
export function resolveEntitySurfaceLabel(entityId: EntityClass): string {
  const entity = getEntity(entityId);
  if (!entity) return '';
  return (
    WORKSPACE_ATLAS[entity.homeSurfaceId]?.label ??
    getSurface(entity.homeSurfaceId)?.label ??
    entity.fallbackSurfaceLabel
  );
}

/**
 * Builds the closed P0 read-tool -> dashboard surface label map from the
 * entity and surface registries.
 */
export function buildToolSurfaceProjection(): Readonly<Record<string, string>> {
  const donors = resolveEntitySurfaceLabel('donations');
  const finance = resolveEntitySurfaceLabel('financial_transactions');
  const programs = resolveEntitySurfaceLabel('programs');
  const grants = resolveEntitySurfaceLabel('grants');
  const campaigns = resolveEntitySurfaceLabel('campaigns');
  const team = resolveEntitySurfaceLabel('team');
  const home = resolveEntitySurfaceLabel('organization');
  const events = resolveEntitySurfaceLabel('events');
  const givingMap = getSurface('discovery-map')?.label ?? 'Giving Map';
  const verification =
    WORKSPACE_ATLAS.verification?.label ?? getSurface('verification')?.label ?? 'Verification';

  return Object.freeze({
    // Donors
    list_top_donors: donors,
    list_lapsed_donors: donors,
    list_unthanked_gifts: donors,
    list_recent_donations: donors,
    get_giving_summary: donors,
    list_donor_call_list: donors,
    prepare_giving_link: donors,

    // Finance
    list_recent_transactions: finance,
    get_burn_summary: finance,
    get_board_money_pack: finance,
    get_reporting_readiness: finance,
    get_program_cost_snapshot: finance,

    // Programs and ledger reads
    get_integration_status: finance,
    read_connected_source: finance,
    list_funds: finance,
    list_budgets: finance,
    list_active_programs: programs,
    get_program_detail: programs,
    list_program_artifacts: programs,
    get_program_surface_activity: programs,
    list_program_campaigns: programs,
    discover_volunteer_opportunities: programs,

    // Grants
    list_open_grants: grants,
    list_awarded_grants: grants,
    list_grant_allocations: grants,
    list_grant_applications: grants,

    // Campaigns
    list_active_campaigns: campaigns,

    // Team
    list_team_members: team,
    list_volunteers: team,
    list_coordination_loops: team,

    // Giving Map
    get_map_presence: givingMap,
    list_nearby_orgs: givingMap,
    world_indicator: givingMap,
    world_rank: givingMap,
    world_places_where: givingMap,
    world_who_works_here: givingMap,
    map_focus: givingMap,

    // Verification
    get_verification_status: verification,
    list_verification_attestations: verification,
    get_compliance_posture: verification,

    // Home
    list_open_work_items: home,
    list_active_monitors: home,
    get_activity_digest: home,

    // Events
    list_recent_events: events,
    check_org_calendar: events,

    // Flag-gated thread reads (T24)
    get_teammate_activity: team,
    who_can_do: team,

    // Connector reads
    ...Object.fromEntries(CONNECTOR_READ_CAPABILITY_NAMES.map((name) => [name, donors])),
  });
}
