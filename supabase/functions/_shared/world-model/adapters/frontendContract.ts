/**
 * Frontend contract adapter — typed client interface for the frontend.
 *
 * Phase 2 will implement this as the bridge between
 * src/api/domains/worldModelTypes.ts and the Edge functions.
 *
 * DEPENDENCY DIRECTION: The registry NEVER imports an adapter.
 * Adapters IMPORT the registry.
 */

import type { CapabilityResult, CapabilityScope } from '../registry/mod.ts';

/**
 * Frontend client interface for the world model.
 * The frontend uses this contract to invoke capabilities via Edge functions.
 */
export type WorldModelClient = {
  /** Invoke a capability by name with typed args. */
  invoke: (name: string, args: Record<string, unknown>) => Promise<CapabilityResult>;

  /** List available capabilities for the caller's scope. */
  listCapabilities: (
    scope: CapabilityScope,
  ) => Promise<{ name: string; description: string; scope: CapabilityScope }[]>;
};

/**
 * Create a WorldModelClient instance.
 *
 * @throws Error — not implemented in Phase 1
 */
export function createWorldModelClient(): WorldModelClient {
  throw new Error(
    'createWorldModelClient is not implemented. Phase 2 will build the frontend adapter.',
  );
}
