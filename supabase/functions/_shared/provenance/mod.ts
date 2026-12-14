/**
 * Provenance contract — Edge (Deno) barrel.
 *
 * Public entry for the entity-agnostic provenance contract: the
 * `SourceAttribution` shape, the L0 to L4 verification ladder, and the build /
 * validate / derive helpers. Import from here.
 *
 * DUPLICATION IS INTENTIONAL — mirrored in `src/types/provenance.ts`. No
 * cross-runtime import.
 */

export type {
  RevisionEvent,
  SourceAttribution,
  SourceAttributionMap,
  SourceConfidence,
  SourceKind,
  VerificationLevel,
} from './types.ts';

export { confidenceToLadderFloor, deriveVerificationLevel, levelRank } from './ladder.ts';

export { buildAttribution, validateAttribution } from './attribution.ts';
