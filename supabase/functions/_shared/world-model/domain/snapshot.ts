/**
 * WorldModelSnapshot — the canonical state (S) of one nonprofit's world.
 *
 * This is the single coherent type that all snapshot builders produce
 * projections of. Phase 2 adapters will load/materialize a full or partial
 * snapshot from the database. Phase 3 makes this forkable (branch/copy).
 *
 * Design: every field is optional because a snapshot may be partial — only
 * the entities that were loaded. The `loaded` set tracks what was fetched
 * so downstream code can distinguish "empty" from "not loaded".
 */

import type { ISODateTime, EntityId } from './types.ts';
import type { Organization, OrganizationFlags } from './organization.ts';
import type { Program, ProgramFinancialRollup } from './program.ts';
import type { WorkspaceGrant, GrantOpportunity, Funder } from './grant.ts';
import type { GrantApplication } from './grantApplication.ts';
import type { Campaign } from './campaign.ts';
import type { Event } from './event.ts';
import type { Donation } from './donation.ts';
import type { TeamMember } from './team.ts';
import type { FinancialTransaction } from './financialTransaction.ts';
import type { CrossPillarRollup } from './crossPillarRollup.ts';
import type { OrgAssertion } from './assertion.ts';

/**
 * Entity classes that can be loaded into a snapshot.
 * Used by `loaded` set to track what the snapshot contains.
 */
export type EntityClass =
  | 'organization'
  | 'programs'
  | 'grants'
  | 'grant_applications'
  | 'opportunities'
  | 'funders'
  | 'campaigns'
  | 'events'
  | 'donations'
  | 'team'
  | 'financial_transactions'
  | 'assertions';

/**
 * Entity classes that back day-one completeness (identity, programs, money,
 * grants). Knowledge rides as a ledger sidecar, not an EntityClass. Extra
 * classes above may stay on the snapshot type and are not required for day one.
 */
export const DAY_ONE_ENTITY_CLASSES = [
  'organization',
  'programs',
  'financial_transactions',
  'grant_applications',
] as const;

export type DayOneEntityClass = (typeof DAY_ONE_ENTITY_CLASSES)[number];

/**
 * Org-level rollup — aggregated numbers across the whole org.
 * Matches crossPillarSnapshot's `CrossPillarOrgRollup`.
 */
export type OrgRollup = {
  activePrograms: number;
  openGrantApplications: number;
  awardedGrantApplications: number;
  donations90dCount: number;
  donations90dSum: number;
  upcomingEvents30d: number;
};

/**
 * WorldModelSnapshot — immutable value representing the nonprofit's state
 * at a point in time.
 *
 * Phase 3 will make this copyable for hypothetical branching.
 * Phase 4 will let capabilities apply effects to a copy.
 */
export type WorldModelSnapshot = {
  /** When this snapshot was assembled. */
  generatedAt: ISODateTime;

  /** The nonprofit this snapshot describes. */
  nonprofitId: EntityId;

  /** Which entity classes were loaded (distinguishes "empty" from "not queried"). */
  loaded: Set<EntityClass>;

  /** The organization identity and profile. */
  organization: Organization | null;

  /** Derived flags from organization state. */
  organizationFlags: OrganizationFlags | null;

  /** Programs owned by this org. */
  programs: Program[];

  /** Per-program financial rollups (computed, not stored). */
  programRollups: Map<EntityId, ProgramFinancialRollup>;

  /** The org's workspace grants (their pipeline). */
  grants: WorkspaceGrant[];

  /** Formal grant applications (against opportunities). */
  grantApplications: GrantApplication[];

  /** External grant opportunities (public index). */
  opportunities: GrantOpportunity[];

  /** Known funders. */
  funders: Funder[];

  /** Campaigns. */
  campaigns: Campaign[];

  /** Events. */
  events: Event[];

  /** Donations. */
  donations: Donation[];

  /** Team members. */
  team: TeamMember[];

  /** Financial ledger rows (internal-only; no PII fields). */
  financialTransactions: FinancialTransaction[];

  /** Current org-record assertions (valid_to null). Chat residue stays off this list. */
  assertions: OrgAssertion[];

  /** Org-wide rollup numbers. */
  orgRollup: OrgRollup | null;

  /** Org-wide cross-pillar aggregate (computed, not stored). */
  crossPillarRollup: CrossPillarRollup | null;
};

/**
 * Create an empty snapshot for a given nonprofit.
 * Use this as the starting point; loaders populate entity arrays.
 */
export function createEmptySnapshot(nonprofitId: EntityId): WorldModelSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    nonprofitId,
    loaded: new Set(),
    organization: null,
    organizationFlags: null,
    programs: [],
    programRollups: new Map(),
    grants: [],
    grantApplications: [],
    opportunities: [],
    funders: [],
    campaigns: [],
    events: [],
    donations: [],
    team: [],
    financialTransactions: [],
    assertions: [],
    orgRollup: null,
    crossPillarRollup: null,
  };
}

/**
 * Check whether a specific entity class has been loaded into a snapshot.
 * Prevents consumers from confusing "no data" with "wasn't queried".
 */
export function isEntityLoaded(snapshot: WorldModelSnapshot, entityClass: EntityClass): boolean {
  return snapshot.loaded.has(entityClass);
}
