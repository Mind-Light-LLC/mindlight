/**
 * World Model — top-level barrel export.
 *
 * Phase 1: Domain model (S) + Capability registry (A).
 * Phase 2: Adapters (Gemini implemented, MCP/frontend stubs).
 * Phase 3: Forkable state (branch/fork/diff primitives).
 * Phase 4: Deterministic transition function (exact effects).
 * Phase 5: Learned dynamics (stochastic shell — predictions).
 * Phase 6: Planning (goal-directed multi-step strategy search).
 * Import from here for the public API of the world-model library.
 */

// Domain model (state space S)
export * from './domain/mod.ts';

// Capability registry (action space A)
export * from './registry/mod.ts';
export { DONOR_PORTAL_CAPABILITIES, DONOR_PORTAL_EXTENDED_CATALOG } from './registry/catalog.ts';
export {
  normalizeDonorGivingRail,
  type DonorGivingRail,
  type DonorTaxBucket,
} from './registry/donorPortalCapabilities.ts';

// Adapter interfaces (Phase 2)
export * from './adapters/mod.ts';

// Forkable state + transition function (Phase 3 + 4)
export * from './state/mod.ts';

// Learned dynamics (Phase 5 — stochastic shell)
export * from './dynamics/mod.ts';

// Planning (Phase 6 — goal-directed strategy search)
export * from './planning/mod.ts';
