/**
 * ═══════════════════════════════════════════════════════════════════════════
 * Shared UI primitives — public barrel
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Import shared primitives via this barrel, not from deep paths:
 *
 *   import { Modal, Badge, LoadingState } from '@components/ui';
 *
 * See docs/refactor/WAVE_0_5_UI_PRIMITIVES.md for the migration contract
 * (Wave 1-3 file splits MUST adopt these primitives 1:1 where they apply).
 *
 * Pruned 2026-09-01 to the names something actually imports through it. The
 * dead-code ratchet (knip:gate, in gatePlan) counts every re-export nothing
 * consumes, so a primitive is added here when its first barrel consumer
 * appears, not in advance. Consumers that import a primitive by its own path
 * are unaffected.
 */

// Wave 0.5 primitives.
export { Badge } from './Badge';
export type { BadgeProps } from './Badge';

export { Modal } from './Modal';

export { LoadingState } from './LoadingState';

export { MlGlassPanel } from './MlGlassPanel/MlGlassPanel';

export { StatTile, StatTileGrid, type StatTileProps } from './StatTile';

export { OrgLogo } from './OrgLogo';
