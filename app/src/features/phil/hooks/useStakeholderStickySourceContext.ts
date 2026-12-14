/**
 * React sticky `sourceContext` hook binding Phil turns to the active stakeholder discipline.
 * Zero `any`, zero em dashes.
 */
import { useMemo } from 'react';
import type { StakeholderPrincipalKind } from '@api';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useTestOrgDisciplinePreview } from '@contexts/TestOrgDisciplinePreviewContext';
import { mapPrincipalToPhilRole } from '../stakeholderBridge/stakeholderPhilRoleMap';

export function useStakeholderStickySourceContext(
  baseSticky: Record<string, unknown> | null,
): Record<string, unknown> | null {
  const sp = useStakeholderPrincipal();
  const preview = useTestOrgDisciplinePreview();

  const effectiveKind: StakeholderPrincipalKind | null = preview.enabled
    ? preview.activeDiscipline
    : sp.principalKind;

  return useMemo(() => {
    const shouldAttach =
      Boolean(effectiveKind && effectiveKind !== 'nonprofit') ||
      (preview.enabled && effectiveKind === 'nonprofit');
    if (!shouldAttach || !effectiveKind) return baseSticky;

    const philRole = mapPrincipalToPhilRole(effectiveKind, sp.activeRoleTier ?? 'owner');
    return {
      ...(baseSticky ?? {}),
      viewer_principal_kind: effectiveKind,
      phil_stakeholder_role: philRole,
      ...(preview.enabled ? { stakeholder_discipline_preview: true } : {}),
    };
  }, [baseSticky, effectiveKind, preview.enabled, sp.activeRoleTier]);
}
