import type { FeatureFlagDefinition } from './registry';

/**
 * Public REST API flags, spread into `FEATURE_FLAGS` (kept apart so the registry stays
 * under the modularity target). Mirrored in the Edge registry like every other flag.
 */
export const API_FEATURE_FLAGS = [
  {
    key: 'api.developer_portal',
    owner: 'platform',
    description:
      'The Developers panel in Settings: REST API keys with rotation, 14-day usage, and the request log.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason:
      'It mints credentials that read organization data from outside the workspace, and access depends on the plan tier.',
    addedOn: '2026-11-25',
    removeBy: '2027-03-31',
  },
] as const satisfies readonly FeatureFlagDefinition[];
