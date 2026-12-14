/**
 * ═══════════════════════════════════════════════════════════════════════════
 * Trust primitives: public barrel
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Reusable presentational components that visualize how well-supported a claim
 * is. Import via this barrel, not from deep paths:
 *
 *   import { TrustBadge, CitationChip } from '@components/ui/trust';
 *
 * Presentational only: no data fetching, no writes, no PII. Level derivation
 * lives in the provenance contract (`@/types/provenance`); these components
 * render a level and a source reference, nothing more.
 *
 * Mirrors the `src/components/ui/index.ts` pattern. No deep imports into this
 * folder's internals.
 */

export { TrustBadge } from './TrustBadge';
export type { TrustBadgeProps, TrustBadgeSize } from './TrustBadge';

export { CitationChip } from './CitationChip';
export type { CitationChipProps } from './CitationChip';

// Re-export the verification level type from the canonical contract so callers
// can type a level without a second import. Single source of truth stays
// `@/types/provenance`.
export type { VerificationLevel } from '@/types/provenance';
