import { useCallback, useEffect, useMemo, useState } from 'react';

import { intelligenceApi } from '@api';
import { useOrganization } from '@/hooks/useOrganization';

import { buildGovernanceSnapshot } from '../../governanceUtils';
import { safeArray } from '../governancePanel.formatters';

export type GovernanceSnapshot = ReturnType<typeof buildGovernanceSnapshot>;
export type TeamMember = Record<string, unknown>;

export interface UseGovernancePanelArgs {
  nonprofit?: Record<string, unknown> | null;
  team?: TeamMember[];
}

/**
 * Live governance signals for the Phil AI settings panel: memory entries, the
 * work-item queue, and assistant runs, read through `intelligenceApi`.
 *
 * This hook used to also own a "governance state" persisted to localStorage
 * (workspace memory policy, per-staff allocations) that nothing outside the
 * panel ever read. It is gone; see the docblock in `governanceUtils.ts`. What
 * remains here is only what Phil is actually doing right now.
 */
export function useGovernancePanel({ nonprofit = null, team = [] }: UseGovernancePanelArgs) {
  const {
    org,
    team: orgTeam,
    usage,
    userRole,
    isLoading: orgLoading,
    refresh: refreshOrganization,
  } = useOrganization();

  const effectiveOrg = (nonprofit ?? org) as Record<string, unknown> | null | undefined;
  const effectiveTeam: TeamMember[] = team.length > 0 ? team : (orgTeam as TeamMember[]);
  const rawOrgId = effectiveOrg?.id;
  const resolvedNonprofitId = typeof rawOrgId === 'string' && rawOrgId.length > 0 ? rawOrgId : null;
  const canEdit = userRole === 'admin';

  const [memoryEntries, setMemoryEntries] = useState<Record<string, unknown>[]>([]);
  const [workItems, setWorkItems] = useState<Record<string, unknown>[]>([]);
  const [assistantRuns, setAssistantRuns] = useState<Record<string, unknown>[]>([]);
  const [isSignalsLoading, setIsSignalsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSignals = useCallback(
    async (softRefresh = false) => {
      if (!resolvedNonprofitId) {
        setIsSignalsLoading(false);
        return;
      }

      setError(null);
      if (softRefresh) {
        setIsRefreshing(true);
      } else {
        setIsSignalsLoading(true);
      }

      try {
        const [memoryResult, queueResult, runsResult] = await Promise.all([
          intelligenceApi.listMemoryEntries(resolvedNonprofitId, { limit: 100 }),
          intelligenceApi.listWorkItems(resolvedNonprofitId, { limit: 100 }),
          intelligenceApi.listAssistantRuns(resolvedNonprofitId, { limit: 100 }),
        ]);

        if (memoryResult.error || queueResult.error || runsResult.error) {
          const err = memoryResult.error ?? queueResult.error ?? runsResult.error;
          throw err;
        }

        setMemoryEntries(safeArray(memoryResult.data) as Record<string, unknown>[]);
        setWorkItems(safeArray(queueResult.data) as Record<string, unknown>[]);
        setAssistantRuns(safeArray(runsResult.data) as Record<string, unknown>[]);
      } catch {
        setError('We could not refresh Phil governance signals right now.');
      } finally {
        setIsSignalsLoading(false);
        setIsRefreshing(false);
      }
    },
    [resolvedNonprofitId],
  );

  useEffect(() => {
    void loadSignals().catch(() => setIsSignalsLoading(false));
  }, [loadSignals]);

  const snapshot = useMemo(
    () =>
      buildGovernanceSnapshot({
        usage: usage as Parameters<typeof buildGovernanceSnapshot>[0]['usage'],
        memoryEntries: memoryEntries as Parameters<
          typeof buildGovernanceSnapshot
        >[0]['memoryEntries'],
        workItems: workItems as Parameters<typeof buildGovernanceSnapshot>[0]['workItems'],
        assistantRuns: assistantRuns as Parameters<
          typeof buildGovernanceSnapshot
        >[0]['assistantRuns'],
        team: effectiveTeam as Parameters<typeof buildGovernanceSnapshot>[0]['team'],
      }),
    [assistantRuns, effectiveTeam, memoryEntries, usage, workItems],
  );

  return {
    nonprofitId: resolvedNonprofitId,
    orgLoading,
    refreshOrganization,
    isSignalsLoading,
    isRefreshing,
    error,
    snapshot,
    loadSignals,
    canEdit,
  };
}
