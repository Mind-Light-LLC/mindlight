/**
 * Grant entities — both workspace grants (org's own pipeline) and external
 * grant opportunities (the public index).
 *
 * Unifies: phil-v2/tools/listOpenGrants, crossPillarSnapshot grant joins,
 * and the `nonprofit_grants` / `grant_opportunities` tables.
 */

import type { BaseEntity, EntityId, ISODate, MonetaryAmount } from './types.ts';

/**
 * Workspace grant pipeline statuses (nonprofit_grants table).
 * These represent the org's internal tracking of their grant pursuit.
 */
export type WorkspaceGrantStatus =
  | 'researching'
  | 'drafting'
  | 'submitted'
  | 'pending'
  | 'reporting'
  | 'awarded'
  | 'declined'
  | 'dismissed'
  | string;

/** Statuses considered "open" / actionable from the org's perspective. */
export const OPEN_GRANT_STATUSES: WorkspaceGrantStatus[] = [
  'researching',
  'drafting',
  'submitted',
  'pending',
  'reporting',
];

/** Statuses considered "closed" — no further action expected. */
export const CLOSED_GRANT_STATUSES: WorkspaceGrantStatus[] = ['awarded', 'declined', 'dismissed'];

/**
 * WorkspaceGrant — a grant the nonprofit is actively tracking/pursuing.
 * Stored in `nonprofit_grants`. May link to an external GrantOpportunity.
 */
export type WorkspaceGrant = BaseEntity & {
  nonprofitId: EntityId;
  /** Link to the program this grant supports (nullable). */
  programId: EntityId | null;
  /** Link to the external opportunity this was saved from (nullable). */
  opportunityId: EntityId | null;
  /** Funder name (denormalized for display). */
  funderName: string | null;
  /** Grant title / name. */
  name: string;
  status: WorkspaceGrantStatus;
  amountRequested: MonetaryAmount | null;
  amountAwarded: MonetaryAmount | null;
  deadline: ISODate | null;
  focusArea: string | null;
};

/**
 * External grant opportunity — the public index of available grants.
 * Stored in `grant_opportunities`. Not org-specific.
 */
export type GrantOpportunity = BaseEntity & {
  title: string;
  funderName: string | null;
  funderId: EntityId | null;
  description: string | null;
  amountMin: MonetaryAmount | null;
  amountMax: MonetaryAmount | null;
  deadline: ISODate | null;
  eligibility: string | null;
  focusAreas: string[];
  sourceUrl: string | null;
  /** Whether this opportunity is currently accepting applications. */
  isOpen: boolean;
};

/**
 * Funder entity — an organization or foundation that provides grants.
 * May be enriched from Candid, 990 data, or manual entry.
 */
export type Funder = BaseEntity & {
  name: string;
  ein: string | null;
  websiteUrl: string | null;
  description: string | null;
  /** Total giving (known, historical). */
  totalGiving: MonetaryAmount | null;
  focusAreas: string[];
};

/** Projection used by Phil tools when returning grant summaries. */
export type WorkspaceGrantSummary = Pick<
  WorkspaceGrant,
  'id' | 'name' | 'funderName' | 'status' | 'amountRequested' | 'deadline' | 'focusArea'
>;

/** Helper: is a grant status considered "open"? */
export function isOpenGrantStatus(status: string): boolean {
  return OPEN_GRANT_STATUSES.includes(status as WorkspaceGrantStatus);
}
