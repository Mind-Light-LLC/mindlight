/**
 * @module features/skills/hooks/useSkillCatalog
 *
 * Reads the generated capability catalog (via the `@/features/phil` barrel),
 * filters it to the workspace command surface for the current plan, and returns
 * the grouped + flattened palette model for a given search query. The skill
 * list is derived, never hardcoded: new registry skills appear after
 * `npm run phil:manifest`.
 *
 * The catalog loads on demand (`usePhilCapabilityCatalog`), so the first render
 * before it arrives returns empty lists with `loading: true`; the hook renders
 * again with the full list once it lands.
 */
import { useMemo } from 'react';
import { usePhilCapabilityCatalog } from '@features/phil';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { buildPaletteModel } from '../runtime/skillCatalogModel';
import type { SkillAudience, SkillGroup, SkillEntry } from '../types';

type WorkspaceAudience = {
  planTier?: unknown;
  meetsTierRequirement?: unknown;
};

/** Read plan + tier-check from the workspace context, with safe fallbacks. */
function useSkillAudience(): SkillAudience {
  const workspace = useWorkspace() as WorkspaceAudience;
  const planTier = typeof workspace.planTier === 'string' ? workspace.planTier : 'free';
  const meetsTierRequirement =
    typeof workspace.meetsTierRequirement === 'function'
      ? (workspace.meetsTierRequirement as (required: string) => boolean)
      : () => true;
  return { planTier, meetsTierRequirement };
}

export type UseSkillCatalogResult = {
  /** Filtered, domain-grouped skills for the current query. */
  groups: SkillGroup[];
  /** Flattened visible order for arrow-key navigation. */
  flat: SkillEntry[];
  /** Total workspace skills available before the query filter (for the empty hint). */
  totalAvailable: number;
  /** True while the capability catalog is still loading (lists are empty until then). */
  loading: boolean;
};

/**
 * Build the palette view for the given query. Memoized on the audience and the
 * query so typing is cheap.
 */
export function useSkillCatalog(query: string): UseSkillCatalogResult {
  const audience = useSkillAudience();
  const { catalog, loading } = usePhilCapabilityCatalog();

  return useMemo(() => {
    const { groups, flat } = buildPaletteModel(catalog, audience, query);
    const { flat: allWorkspace } = buildPaletteModel(catalog, audience, '');
    return { groups, flat, totalAvailable: allWorkspace.length, loading };
  }, [audience, catalog, loading, query]);
}
