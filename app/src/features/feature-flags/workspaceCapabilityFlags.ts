import type { FeatureFlagDefinition } from './registry';

/**
 * Workspace capability flags registered in `WORKSPACE_DARK_FEATURE_FLAGS`.
 * `multi_stakeholder_orchestration_v1` stages dark at `ring_0` (`defaultEnabled: false`)
 * on `mind-light-test-nonprofit` / explicit `public.org_feature_flags` (`D-2026-10-06a`,
 * `D-2026-12-09a`, `D-2026-12-14a`), while GA capabilities run at `ring_2` with per-org
 * kill switches (`enabled = false`). Mirrored in `supabase/functions/_shared/orgFeatureFlags/registry.ts`.
 */
export const WORKSPACE_CAPABILITY_FEATURE_FLAGS = [
  {
    key: 'multi_stakeholder_orchestration_v1',
    owner: 'platform',
    description:
      'Enables stakeholder principals, multi-hat memberships, and bilateral workspace grants across organizations.',
    defaultEnabled: false,
    rolloutRing: 'ring_0',
    redTier: true,
    redTierReason:
      'Opens stakeholder principal memberships and bilateral workspace grants across organizations.',
    addedOn: '2026-12-05',
    removeBy: '2027-03-31',
  },
  {
    key: 'programs.photo_observation_capture',
    owner: 'product-web',
    description:
      'Enables multimodal photo counting, mission metrics, and participant observation capture in Programs.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: true,
    redTierReason: 'Captures multimodal participant observations and mission metrics in Programs.',
    addedOn: '2026-12-06',
    removeBy: '2027-03-31',
  },
  {
    key: 'campaigns.adaptive_blueprint',
    owner: 'product-web',
    description: 'Shows the adaptive Campaign Blueprint side sheet drafted with Phil in Campaigns.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-12-08',
    removeBy: '2027-03-31',
  },
  {
    key: 'phil.inline_browser_chat_ui',
    owner: 'phil-platform',
    description: 'Shows inline browser session cards and live takeover controls inside Phil chat.',
    defaultEnabled: true,
    rolloutRing: 'ring_2',
    redTier: false,
    addedOn: '2026-12-10',
    removeBy: '2027-03-31',
  },
] as const satisfies readonly FeatureFlagDefinition[];
