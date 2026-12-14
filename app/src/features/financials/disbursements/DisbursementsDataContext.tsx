/**
 * Disbursements page data context and Proof-Lock second-approver mutation gate.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@api';
import { getDisbursementsOverview, type DisbursementsOverview } from '@api/domains/disbursements';
import { useFunds } from '@hooks/useFunds';
import { usePlaidAccounts } from '@hooks/usePlaidAccounts';
import type { CardStale } from '@features/widgets';
import type { FinancialsNonprofit } from '../financials-view/types';
import { useConnectorRows } from '../hooks/useConnectorRows';
import { useFinancialsLogic } from '../hooks/useFinancialsLogic';
import { canReleaseDisbursement, type OrgFundLedgerEntry } from './disbursementsGuards';
import {
  buildDisbursementsSurfaceModel,
  type DisbursementsSurfaceModel,
} from './disbursementsProjection';

type DisbursementsLoadState = 'loading' | 'error' | 'ready';

export interface DisbursementsDataContextValue {
  nonprofitId: string | null;
  state: DisbursementsLoadState;
  errorMessage: string | null;
  overview: DisbursementsOverview | null;
  model: DisbursementsSurfaceModel | null;
  actorUserId: string | null;
  canApproveFinance: boolean;
  approvingId: string | null;
  actionError: string | null;
  reviewModalOpen: boolean;
  drawdownModalOpen: boolean;
  plaidConnected?: boolean;
  quickbooksConnected?: boolean;
  stale?: CardStale | null;
  focusedRequestId?: string | null;
  openReviewModal: (requestId?: string) => void;
  closeReviewModal: () => void;
  openDrawdownModal: () => void;
  closeDrawdownModal: () => void;
  retry: () => Promise<void>;
  approveRequest: (requestId: string) => Promise<boolean>;
}

const DisbursementsContext = createContext<DisbursementsDataContextValue | null>(null);

export function useDisbursementsData(): DisbursementsDataContextValue {
  const ctx = useContext(DisbursementsContext);
  if (!ctx) throw new Error('useDisbursementsData must be used inside DisbursementsDataProvider');
  return ctx;
}

export function DisbursementsDataValue({
  value,
  children,
}: {
  value: DisbursementsDataContextValue;
  children: ReactNode;
}) {
  return <DisbursementsContext.Provider value={value}>{children}</DisbursementsContext.Provider>;
}

interface DisbursementsDataProviderProps {
  nonprofit: FinancialsNonprofit;
  actorUserId?: string | null;
  canApproveFinance?: boolean;
  assignedHouseholdIds?: ReadonlySet<string> | readonly string[];
  teamDisplayNamesById?: Readonly<Record<string, string>>;
  onApproveOverride?: (requestId: string, actorUserId: string) => Promise<void>;
  children: ReactNode;
}

export function DisbursementsDataProvider({
  nonprofit,
  actorUserId = null,
  canApproveFinance = false,
  assignedHouseholdIds,
  teamDisplayNamesById,
  onApproveOverride,
  children,
}: DisbursementsDataProviderProps) {
  const queryClient = useQueryClient();
  const nonprofitId =
    typeof nonprofit.id === 'string' && nonprofit.id !== 'unclaimed-user-dashboard'
      ? nonprofit.id
      : null;

  const { funds } = useFunds(nonprofitId);
  const { isConnected: plaidConnected, lastSync: plaidLastSync } = usePlaidAccounts(nonprofitId);
  const { quickbooksConnected } = useConnectorRows(nonprofitId);
  const logic = useFinancialsLogic(nonprofit);

  const grantPeriodEndsByFundId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of funds) {
      if (f.id && typeof f.expires_at === 'string' && f.expires_at) map[f.id] = f.expires_at;
    }
    return map;
  }, [funds]);

  const queryKey = useMemo(
    () => ['financials', 'disbursements', nonprofitId, actorUserId] as const,
    [nonprofitId, actorUserId],
  );

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await getDisbursementsOverview(nonprofitId ?? '', {
        actorUserId,
        grantPeriodEndsByFundId,
      });
      if (res.error || !res.data) {
        throw new Error(res.error?.message ?? 'Disbursements could not be loaded.');
      }
      return res.data;
    },
    enabled: Boolean(nonprofitId),
    staleTime: 60_000,
    retry: false,
  });

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [drawdownModalOpen, setDrawdownModalOpen] = useState(false);
  const [focusedRequestId, setFocusedRequestId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const ledgerEntries = useMemo<OrgFundLedgerEntry[]>(
    () =>
      funds.map((f) => ({
        id: f.id,
        name: f.name,
        type: String(f.type ?? 'unrestricted'),
        balanceDollars: Number(f.balance ?? 0),
        createdAt: typeof f.created_at === 'string' ? f.created_at : null,
        expiresAt: typeof f.expires_at === 'string' ? f.expires_at : null,
      })),
    [funds],
  );

  const unrestrictedCashDollars = logic.cashData?.cashKnown
    ? Number(logic.cashData.unrestricted ?? 0)
    : null;
  const monthlyBurnDollars = Number(
    logic.cashData?.provenanceCounts?.avgMonthlyBurn ?? logic.monthlyBurn ?? 0,
  );

  const model = useMemo(
    () =>
      query.data
        ? buildDisbursementsSurfaceModel({
            overview: query.data,
            funds: ledgerEntries,
            plaidConnected,
            plaidLastSync,
            quickbooksConnected,
            unrestrictedCashDollars,
            monthlyBurnDollars,
            actorUserId,
            canApproveFinance,
            assignedHouseholdIds,
            teamDisplayNamesById,
          })
        : null,
    [
      query.data,
      ledgerEntries,
      plaidConnected,
      plaidLastSync,
      quickbooksConnected,
      unrestrictedCashDollars,
      monthlyBurnDollars,
      actorUserId,
      canApproveFinance,
      assignedHouseholdIds,
      teamDisplayNamesById,
    ],
  );

  const approveRequest = useCallback(
    async (requestId: string): Promise<boolean> => {
      setActionError(null);
      const evaluated = query.data?.evaluatedRequests.find((i) => i.request.id === requestId);
      if (!evaluated) {
        setActionError('Disbursement request is no longer on the staged queue.');
        return false;
      }
      const gate = canReleaseDisbursement({ evaluated, actorUserId, canApproveFinance });
      if (!gate.allowed || !actorUserId) {
        setActionError(gate.reason ?? 'Blocked payment cannot be released.');
        return false;
      }
      setApprovingId(requestId);
      try {
        if (onApproveOverride) await onApproveOverride(requestId, actorUserId);
        else {
          const { error } = await api.update('assistance_requests', requestId, {
            status: 'approved',
            approved_by: actorUserId,
            approved_at: new Date().toISOString(),
          });
          if (error) throw new Error(error.message ?? 'Could not record approval.');
        }
        await queryClient.invalidateQueries({ queryKey });
        return true;
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Could not record approval.');
        return false;
      } finally {
        setApprovingId(null);
      }
    },
    [actorUserId, canApproveFinance, onApproveOverride, query.data, queryClient, queryKey],
  );

  const state: DisbursementsLoadState = query.isPending
    ? 'loading'
    : query.isError
      ? 'error'
      : 'ready';
  const stale = useMemo<CardStale | null>(
    () =>
      model?.staleUpdatedLabel
        ? { updated: model.staleUpdatedLabel, refresh: () => void query.refetch() }
        : null,
    [model?.staleUpdatedLabel, query],
  );
  const value = useMemo<DisbursementsDataContextValue>(
    () => ({
      nonprofitId,
      state,
      errorMessage: query.error instanceof Error ? query.error.message : null,
      overview: query.data ?? null,
      model,
      actorUserId,
      canApproveFinance,
      approvingId,
      actionError,
      reviewModalOpen,
      drawdownModalOpen,
      plaidConnected,
      quickbooksConnected,
      stale,
      focusedRequestId,
      openReviewModal: (requestId?: string) => {
        setActionError(null);
        setFocusedRequestId(requestId ?? null);
        setReviewModalOpen(true);
      },
      closeReviewModal: () => {
        setReviewModalOpen(false);
        setFocusedRequestId(null);
      },
      openDrawdownModal: () => setDrawdownModalOpen(true),
      closeDrawdownModal: () => setDrawdownModalOpen(false),
      retry: async () => {
        await query.refetch();
      },
      approveRequest,
    }),
    [
      actionError,
      actorUserId,
      approveRequest,
      approvingId,
      canApproveFinance,
      drawdownModalOpen,
      focusedRequestId,
      model,
      nonprofitId,
      plaidConnected,
      query,
      quickbooksConnected,
      reviewModalOpen,
      stale,
      state,
    ],
  );

  return <DisbursementsContext.Provider value={value}>{children}</DisbursementsContext.Provider>;
}
