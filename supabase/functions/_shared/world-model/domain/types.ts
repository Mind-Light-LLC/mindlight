/**
 * Core primitive types shared across all domain entities.
 *
 * These provide the vocabulary for the canonical nonprofit domain model.
 * Each entity file imports from here for consistency.
 */

/** UUID string — all entity IDs are UUIDs in Supabase. */
export type EntityId = string;

/** ISO-8601 datetime string (e.g. "2026-01-15T09:30:00.000Z"). */
export type ISODateTime = string;

/** ISO-8601 date string (e.g. "2026-01-15"). */
export type ISODate = string;

/** USD amount in cents or as a float — consumers normalize. */
export type MonetaryAmount = number;

/**
 * Every domain entity carries these fields for identity and auditing.
 * Maps to the shared columns pattern across all Mind Light tables.
 */
export type BaseEntity = {
  id: EntityId;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

/**
 * Provenance marker — tracks where a piece of data came from.
 * Required by the NWM design rule: "Anything Phil asserts must trace to a row."
 */
export type Provenance = {
  /** The DB table this data originates from. */
  source: string;
  /** Optional: the specific row ID in that table. */
  sourceId?: EntityId;
  /** When this data was last verified/refreshed from source. */
  asOf: ISODateTime;
};

/**
 * Visibility scope for entities — aligns with RLS patterns.
 * `private`: only visible to authenticated org members.
 * `public`: visible via anonymous/discovery endpoints.
 * `team`: visible to org members with team-level access.
 */
export type Visibility = 'private' | 'public' | 'team';

/**
 * Status lifecycle shared across multiple entity types.
 * Individual entities may restrict to a subset.
 */
export type LifecycleStatus = 'active' | 'inactive' | 'archived' | 'draft';
