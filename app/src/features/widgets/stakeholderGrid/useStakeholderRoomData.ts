import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearinghouseApi,
  corporateCsrLiveApi,
  foundationGmsApi,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  type WorkspaceStakeholderKind,
} from '@api';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjections';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import {
  EMPTY_STAKEHOLDER_BUNDLE,
  deriveStakeholderCardData,
  resolvePlainProvenanceLabel,
  type StakeholderCardChartSpec,
  type StakeholderCardCitationSpec,
  type StakeholderCardFrameState,
  type StakeholderCardResolvedData,
  type StakeholderRoomLiveBundle,
  type StakeholderStencilPayload,
} from './stakeholderCardProjections';
import { resolveStakeholderInitialBundle } from './useRoomCardArrangement';

export { useRoomCardArrangement } from './useRoomCardArrangement';

async function safeList<T>(
  promise: Promise<{ data: T[] | null; error: Error | null }>,
): Promise<T[]> {
  try {
    const res = await promise;
    return res.error ? [] : (res.data ?? []);
  } catch {
    return [];
  }
}

export {
  EMPTY_STAKEHOLDER_BUNDLE,
  deriveStakeholderCardData,
  resolvePlainProvenanceLabel,
  type StakeholderCardChartSpec,
  type StakeholderCardCitationSpec,
  type StakeholderCardFrameState,
  type StakeholderCardResolvedData,
  type StakeholderRoomLiveBundle,
  type StakeholderStencilPayload,
};

export function useStakeholderRoomData(params: {
  principalKind: WorkspaceStakeholderKind;
  principalId: string | null;
  workspaceScopeId: string | null;
  targetNonprofitId: string | null;
  roomKey: string;
  customWorkspaceId?: string | null;
  initialBundle?: Partial<StakeholderRoomLiveBundle>;
  testOrgPreviewSampleMode?: boolean;
  displayOrgName?: string;
}) {
  const {
    principalKind,
    principalId,
    workspaceScopeId,
    targetNonprofitId,
    roomKey,
    customWorkspaceId,
    displayOrgName,
  } = params;
  const initialBundle = useMemo(
    () =>
      resolveStakeholderInitialBundle({
        initialBundle: params.initialBundle,
        testOrgPreviewSampleMode: params.testOrgPreviewSampleMode,
        kind: principalKind,
        targetNonprofitId,
        displayOrgName: displayOrgName ?? 'Mind Light Test Nonprofit',
      }),
    [
      displayOrgName,
      params.initialBundle,
      params.testOrgPreviewSampleMode,
      principalKind,
      targetNonprofitId,
    ],
  );
  const [bundle, setBundle] = useState<StakeholderRoomLiveBundle>(() => ({
    ...EMPTY_STAKEHOLDER_BUNDLE,
    principalKind,
    ...initialBundle,
  }));
  const [loading, setLoading] = useState<boolean>(Boolean(workspaceScopeId) && !initialBundle);
  const [error, setError] = useState<Error | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const loadedScopeKeyRef = useRef<string | null>(null);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    const scopeKey = `${principalKind}:${principalId ?? ''}:${workspaceScopeId ?? ''}:${targetNonprofitId ?? ''}`;
    if (initialBundle) {
      loadedScopeKeyRef.current = scopeKey;
      setBundle({ ...EMPTY_STAKEHOLDER_BUNDLE, principalKind, ...initialBundle });
      setLoading(false);
      setError(null);
      return undefined;
    }
    if (!workspaceScopeId) {
      loadedScopeKeyRef.current = null;
      setBundle({ ...EMPTY_STAKEHOLDER_BUNDLE, principalKind });
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    if (loadedScopeKeyRef.current !== scopeKey) {
      setLoading(true);
    }
    setError(null);

    const load = async () => {
      try {
        const [layouts, customWorkspaces, membershipsRes] = await Promise.all([
          stakeholderWorkspacesApi.listCardLayouts(workspaceScopeId, roomKey),
          stakeholderWorkspacesApi.listCustomWorkspaces(workspaceScopeId),
          stakeholderPrincipalsApi.listMyPrincipalMemberships(),
        ]);

        const storeWsId = customWorkspaceId ?? customWorkspaces[0]?.id ?? null;
        const storeRows = storeWsId
          ? await stakeholderWorkspacesApi.listStoreRows(storeWsId, workspaceScopeId, 100)
          : [];

        const grantsRes =
          principalKind === 'nonprofit' && targetNonprofitId
            ? await stakeholderPrincipalsApi.listBilateralGrantsForNonprofit(targetNonprofitId)
            : principalId
              ? await stakeholderPrincipalsApi.listBilateralGrantsForPrincipal(principalId)
              : { data: [], error: null };

        const csrRes =
          principalKind === 'corporate' && principalId
            ? await clearinghouseApi.getCorporateCsrPolicy(principalId)
            : { data: null, error: null };

        const shiftsRes =
          principalKind === 'corporate' && principalId
            ? await clearinghouseApi.listTeamVolunteerShiftHolds({
                corporatePrincipalId: principalId,
              })
            : targetNonprofitId
              ? await clearinghouseApi.listTeamVolunteerShiftHolds({
                  nonprofitId: targetNonprofitId,
                })
              : { data: [], error: null };

        const rfpsRes =
          principalKind === 'foundation' && principalId
            ? await clearinghouseApi.listFoundationGrantRfps(principalId)
            : { data: [], error: null };

        const granteeRes =
          (principalKind === 'foundation' || principalKind === 'board') &&
          principalId &&
          targetNonprofitId
            ? await clearinghouseApi.projectGranteeRoom(principalId, targetNonprofitId)
            : { data: null, error: null };

        const passRes =
          principalKind === 'beneficiary' && principalId
            ? await clearinghouseApi.listBeneficiaryPassAllowances({
                beneficiaryPrincipalId: principalId,
              })
            : { data: [], error: null };

        let foundationGms: FoundationGmsLiveBundle | null = null;
        if (principalKind === 'foundation' && principalId) {
          const [
            submissions,
            reviews,
            advisedFunds,
            awards,
            tranches,
            siteVisits,
            clarificationThreads,
          ] = await Promise.all([
            safeList(foundationGmsApi.listFoundationRfpSubmissions(principalId)),
            safeList(foundationGmsApi.listFoundationApplicationReviews(principalId)),
            safeList(foundationGmsApi.listFoundationAdvisedFunds(principalId)),
            safeList(foundationGmsApi.listFoundationGrantAwards(principalId)),
            safeList(foundationGmsApi.listFoundationGrantTranches(principalId)),
            safeList(foundationGmsApi.listFoundationSiteVisits(principalId)),
            safeList(foundationGmsApi.listBilateralClarificationThreads(principalId)),
          ]);
          foundationGms = {
            rfps: rfpsRes.data ?? [],
            submissions,
            reviews,
            advisedFunds,
            awards,
            tranches,
            siteVisits,
            clarificationThreads,
            granteeProjections: granteeRes.data ? [granteeRes.data] : [],
          };
        }

        let corporateCsr: CorporateCsrLiveDataset | null = null;
        if (principalKind === 'corporate' && principalId) {
          const [employees, matchRequests, payoutBatches, volunteerLogs] = await Promise.all([
            safeList(corporateCsrLiveApi.listCorporateEmployeeRoster(principalId)),
            safeList(corporateCsrLiveApi.listCorporateMatchRequests(principalId)),
            safeList(corporateCsrLiveApi.listCorporatePayoutBatches(principalId)),
            safeList(corporateCsrLiveApi.listCorporateVolunteerLogs(principalId)),
          ]);
          corporateCsr = {
            corporateName: displayOrgName ?? 'Corporate Partner',
            fiscalYear: new Date().getUTCFullYear(),
            policy: csrRes.data ?? null,
            employees,
            matchRequests,
            payoutBatches,
            volunteerLogs,
            shiftHolds: shiftsRes.data ?? [],
          };
        }

        if (cancelled) return;
        loadedScopeKeyRef.current = scopeKey;
        setBundle({
          principalKind,
          layouts,
          customWorkspaces,
          storeRows,
          memberships: membershipsRes.data ?? [],
          bilateralGrants: grantsRes.data ?? [],
          csrPolicy: csrRes.data ?? null,
          shiftHolds: shiftsRes.data ?? [],
          rfps: rfpsRes.data ?? [],
          granteeProjection: granteeRes.data ?? null,
          passAllowances: passRes.data ?? [],
          foundationGms,
          corporateCsr,
        });
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error('Could not load workspace cards.'));
        setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    customWorkspaceId,
    displayOrgName,
    initialBundle,
    principalId,
    principalKind,
    reloadTick,
    roomKey,
    targetNonprofitId,
    workspaceScopeId,
  ]);

  return { bundle, setBundle, loading, error, reload };
}
