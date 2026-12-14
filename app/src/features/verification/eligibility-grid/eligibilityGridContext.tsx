/**
 * Shared state and governed action handlers for the Verification Eligibility Grid.
 * Loads VerificationOverview once per organization, filters confidential households for
 * non-assigned staff, and routes Approve (with self-approval prevention) and Send link actions.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CardStale } from '@features/widgets';
import {
  approveEligibilityReceipt,
  checkReceiptApprovalEligibility,
  getVerificationOverview,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import { filterConfidentialOverview } from './eligibilityGridModel';

const DEFAULT_APPROVAL_VALID_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface SendLinkPrefill {
  householdId?: string | null;
  personId?: string | null;
  label?: string;
}

export interface EligibilityGridContextValue {
  state: 'loading' | 'ready' | 'error';
  error: string | null;
  overview: VerificationOverview | null;
  stale?: CardStale;
  nonprofitId: string | null;
  actorUserId: string | null;
  canAct: boolean;
  approvingReceiptId: string | null;
  actionError: string | null;
  actionNotice: string | null;
  retry: () => void;
  approveReceipt: (receiptId: string) => Promise<void>;
  openSendLink: (prefill?: SendLinkPrefill) => void;
  openCard: (cardKey: string) => void;
  clearFeedback: () => void;
}

const EligibilityGridContext = createContext<EligibilityGridContextValue | null>(null);

export function useEligibilityGrid(): EligibilityGridContextValue {
  const ctx = useContext(EligibilityGridContext);
  if (!ctx) {
    throw new Error('useEligibilityGrid must be used within EligibilityGridProvider.');
  }
  return ctx;
}

export interface EligibilityGridProviderProps {
  nonprofitId: string | null;
  actorUserId: string | null;
  canAct: boolean;
  assignedHouseholdIds?: readonly string[];
  initialOverview?: VerificationOverview | null;
  stale?: CardStale;
  onOpenSendLink: (prefill?: SendLinkPrefill) => void;
  onOpenCard: (cardKey: string) => void;
  reloadToken?: number;
  children: ReactNode;
}

export function EligibilityGridProvider(props: EligibilityGridProviderProps) {
  const {
    nonprofitId,
    actorUserId,
    canAct,
    assignedHouseholdIds = [],
    initialOverview,
    stale,
    onOpenSendLink,
    onOpenCard,
    reloadToken = 0,
    children,
  } = props;

  const [rawOverview, setRawOverview] = useState<VerificationOverview | null>(
    () => initialOverview ?? null,
  );
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(() =>
    initialOverview ? 'ready' : nonprofitId ? 'loading' : 'ready',
  );
  const [error, setError] = useState<string | null>(null);
  const [bump, setBump] = useState(0);
  const [approvingReceiptId, setApprovingReceiptId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialOverview) {
      setRawOverview(initialOverview);
      setState('ready');
      setError(null);
      return undefined;
    }
    if (!nonprofitId) {
      setRawOverview(null);
      setState('ready');
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setState('loading');
    setError(null);
    void getVerificationOverview(nonprofitId).then((res) => {
      if (cancelled) return;
      if (res.data) {
        setRawOverview(res.data);
        setState('ready');
      } else {
        setError(res.error?.message ?? 'Could not load verification records right now.');
        setState('error');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bump, initialOverview, nonprofitId, reloadToken]);

  const overview = useMemo(
    () => (rawOverview ? filterConfidentialOverview(rawOverview, assignedHouseholdIds) : null),
    [assignedHouseholdIds, rawOverview],
  );

  const retry = useCallback(() => setBump((n) => n + 1), []);
  const clearFeedback = useCallback(() => {
    setActionError(null);
    setActionNotice(null);
  }, []);

  const approveReceipt = useCallback(
    async (receiptId: string) => {
      setActionError(null);
      setActionNotice(null);
      if (!nonprofitId || !overview) {
        setActionError('Select an active organization before approving a receipt.');
        return;
      }
      const target = overview.receipts.find((r) => r.id === receiptId);
      if (!target) {
        setActionError('Eligibility receipt could not be found.');
        return;
      }
      const expiresAt = new Date(Date.now() + DEFAULT_APPROVAL_VALID_DAYS * DAY_MS).toISOString();
      const guard = checkReceiptApprovalEligibility({
        receipt: target,
        approverUserId: actorUserId,
        expiresAt,
      });
      if (!guard.allowed) {
        setActionError(guard.message ?? 'Receipt cannot be approved by the current user.');
        return;
      }
      setApprovingReceiptId(receiptId);
      try {
        const res = await approveEligibilityReceipt({
          receiptId,
          nonprofitId,
          expiresAt,
        });
        if (!res.data) {
          setActionError(res.error?.message ?? 'Could not approve the eligibility receipt.');
          return;
        }
        setActionNotice('Eligibility receipt approved and recorded with your name.');
        if (initialOverview) {
          setRawOverview((prev) =>
            prev
              ? {
                  ...prev,
                  receipts: prev.receipts.map((r) => (r.id === receiptId ? res.data! : r)),
                }
              : prev,
          );
        } else {
          setBump((n) => n + 1);
        }
      } finally {
        setApprovingReceiptId(null);
      }
    },
    [actorUserId, initialOverview, nonprofitId, overview],
  );

  const value = useMemo<EligibilityGridContextValue>(
    () => ({
      state,
      error,
      overview,
      stale,
      nonprofitId,
      actorUserId,
      canAct,
      approvingReceiptId,
      actionError,
      actionNotice,
      retry,
      approveReceipt,
      openSendLink: onOpenSendLink,
      openCard: onOpenCard,
      clearFeedback,
    }),
    [
      actionError,
      actionNotice,
      actorUserId,
      approveReceipt,
      approvingReceiptId,
      canAct,
      clearFeedback,
      error,
      nonprofitId,
      onOpenCard,
      onOpenSendLink,
      overview,
      retry,
      stale,
      state,
    ],
  );

  return (
    <EligibilityGridContext.Provider value={value}>{children}</EligibilityGridContext.Provider>
  );
}
