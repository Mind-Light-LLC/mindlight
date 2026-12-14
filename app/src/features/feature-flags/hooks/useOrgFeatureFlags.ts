import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { getSessionUserAuth, isAuthConfigured } from '@api/domains/auth';
import { listOrgFeatureFlags } from '@api/domains/orgFeatureFlags';
import {
  allFlagsOff,
  extractOrgFeatureFlagOverrides,
  type FeatureFlagKey,
  type OrgFeatureFlagOverrides,
  type OrgFeatureFlagState,
} from '../registry';
import {
  classifyOrgRolloutRing,
  defaultFlagStateForRing,
  resolveOrgFeatureFlagsForRing,
} from '../rolloutRings';

/**
 * Per-organization feature flags for the web (D-2026-10-06a).
 *
 * Without a resolved live organization, without an authenticated live session, or when the
 * database read fails, every flag resolves OFF (`allFlagsOff()`). For a resolved organization,
 * rollout flags start from `defaultFlagState()` and honor an explicit `enabled = false`
 * kill-switch row in `public.org_feature_flags`, while opt-in consent and dark workspace flags
 * remain OFF until a live row has `enabled = true` (or fall back to profile/team capabilities
 * inside `WorkspaceContext` when no override row exists).
 *
 * This is not a permission. It composes with capability gating (`useWorkspace().permissions`,
 * `hasCapability`) by AND: show a flagged slice only when the flag is on AND the viewer is allowed.
 */

const FLAG_STALE_MS = 5 * 60_000;
const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';
const STATIC_DEMO_ORG_IDS = new Set([
  UNRESOLVED_WORKSPACE_ID,
  'oak street community center',
  'oak-street',
]);
const STATIC_DEMO_ORG_PREFIXES = ['oak-street-', 'demo-'] as const;
const EMPTY_OVERRIDES: OrgFeatureFlagOverrides = Object.freeze({});
const fallbackQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function isNonLiveOrgId(orgId: string): boolean {
  const normalized = orgId.trim().toLowerCase();
  if (!normalized) return true;
  if (STATIC_DEMO_ORG_IDS.has(normalized)) return true;
  return STATIC_DEMO_ORG_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export interface OrgFeatureFlagsState {
  /** True when the flag is enabled for this organization. */
  isEnabled: (key: FeatureFlagKey) => boolean;
  /** Explicit per-org row value (`true` or `false`), or `undefined` when no live row exists. */
  getOverride: (key: FeatureFlagKey) => boolean | undefined;
  overrides: OrgFeatureFlagOverrides;
  flags: OrgFeatureFlagState;
  loading: boolean;
  /** The read failed; every flag is reported off. */
  error: boolean;
}

export function useOrgFeatureFlags(nonprofitId: string | null | undefined): OrgFeatureFlagsState {
  const contextQueryClient = useContext(QueryClientContext);
  const orgId = nonprofitId?.trim() ?? '';
  const hasOrg = !isNonLiveOrgId(orgId);
  const orgRing = hasOrg ? classifyOrgRolloutRing(orgId) : null;
  const queryEnabled = hasOrg && Boolean(contextQueryClient);
  const query = useQuery(
    {
      queryKey: ['workspace', orgId, 'orgFeatureFlags'],
      queryFn: async () => {
        if (isAuthConfigured()) {
          const { data } = await getSessionUserAuth();
          if (!data?.user) {
            return { flags: allFlagsOff(), overrides: EMPTY_OVERRIDES };
          }
        }
        const result = await listOrgFeatureFlags(orgId);
        if (result.error) throw result.error;
        return {
          flags: resolveOrgFeatureFlagsForRing(result.data, orgRing),
          overrides: extractOrgFeatureFlagOverrides(result.data),
        };
      },
      enabled: queryEnabled,
      staleTime: FLAG_STALE_MS,
      retry: contextQueryClient ? 1 : false,
    },
    contextQueryClient ?? fallbackQueryClient,
  );

  const flags =
    !hasOrg || query.isError
      ? allFlagsOff()
      : (query.data?.flags ?? defaultFlagStateForRing(orgRing));
  const overrides =
    !hasOrg || query.isError ? EMPTY_OVERRIDES : (query.data?.overrides ?? EMPTY_OVERRIDES);
  return {
    isEnabled: (key) => flags[key] === true,
    getOverride: (key) => overrides[key],
    overrides,
    flags,
    loading: queryEnabled && query.isPending,
    error: query.isError,
  };
}

/** One flag for one organization. */
export function useOrgFeatureFlag(
  key: FeatureFlagKey,
  nonprofitId: string | null | undefined,
): boolean {
  return useOrgFeatureFlags(nonprofitId).isEnabled(key);
}
