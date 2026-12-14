/**
 * Platform entity record types (Edge / Deno runtime).
 *
 * Unifies the six previously disconnected entity vocabularies into one
 * machine-readable record per World Model EntityClass:
 *   1. Product Contract object (`config/product-contract.yaml` `objects`)
 *   2. Database table, primary key, and monetary columns
 *   3. Phil v3 citation kinds (primary and legacy aliases)
 *   4. Nonprofit Canonical Model (NCM v1) canonical object names
 *   5. Record-access gating kind (`packages/access`), capability domain, and trail prefixes
 *   6. Dashboard home surface id and fallback label
 *
 * Pure types and constants. No I/O, no provider, no DB, no `any`, no em dashes.
 */

import type { EntityClass } from '../world-model/domain/snapshot.ts';
import type { PhilV3CitationKind } from '../philV3/citation.ts';
import type { CanonicalObjectName } from '../canonical/objects.ts';
import type { RecordKind } from '../../../../packages/access/mod.ts';

/**
 * The ten canonical product objects defined in `config/product-contract.yaml`.
 */
export type ProductObjectId =
  | 'org_record'
  | 'programs'
  | 'donors_gifts'
  | 'grants'
  | 'finance'
  | 'team_roles'
  | 'approvals_audit'
  | 'obligations'
  | 'phil'
  | 'public_face';

export const PRODUCT_OBJECT_IDS: readonly ProductObjectId[] = Object.freeze([
  'org_record',
  'programs',
  'donors_gifts',
  'grants',
  'finance',
  'team_roles',
  'approvals_audit',
  'obligations',
  'phil',
  'public_face',
]);

/**
 * One canonical entity class in the platform ontology.
 */
export interface PlatformEntity {
  /** World Model entity class key (`snapshot.ts`). */
  readonly id: EntityClass;
  /** Product Contract object id (`config/product-contract.yaml`). */
  readonly productObject: ProductObjectId;
  /** Backing database table name. */
  readonly table: string;
  /** Primary key column on `table`. */
  readonly primaryKey: string;
  /** Monetary columns on `table` for numeric claim grounding. */
  readonly amountColumns: readonly string[];
  /** Primary Phil v3 citation kind for rows of this entity. */
  readonly citationKind: PhilV3CitationKind;
  /** Secondary or legacy Phil v3 citation kinds that resolve to this entity domain. */
  readonly legacyCitationKinds: readonly PhilV3CitationKind[];
  /** Nonprofit Canonical Model (NCM v1) objects that map into this entity domain. */
  readonly ncmObjects: readonly CanonicalObjectName[];
  /** Record-access kind (`packages/access`) gating reads of this entity, or null when open. */
  readonly recordKind: RecordKind | null;
  /** World Model capability domain associated with this entity, or null when none. */
  readonly capabilityDomain: string | null;
  /** Primary dashboard surface id (`surfaceRegistry.ts`) where this entity lives. */
  readonly homeSurfaceId: string;
  /** Literal fallback surface label when the home surface is hidden from the live atlas. */
  readonly fallbackSurfaceLabel: string;
  /** Trail event type prefixes (`<prefix>.*`) governed by this entity's record access. */
  readonly trailPrefixes: readonly string[];
}
