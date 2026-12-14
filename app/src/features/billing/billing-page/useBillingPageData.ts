import { useState, useEffect, useCallback } from 'react';
import { financialsApi, dashboardApi } from '@api';
import { useOrganization } from '@/hooks/useOrganization';
import type { PendingMemberOrgBillingSummary } from '../PendingMemberWorkspaceBilling';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';
import type {
  BillingDonationRecord,
  BillingInvoice,
  BillingOrganization,
  BillingPaymentMethod,
  BillingProfile,
  BillingRecordsData,
  BillingRsvpRecord,
  BillingTicketRecord,
  BillingUser,
} from './billingPageTypes';

const EMPTY_BILLING_DATA: BillingRecordsData = {
  donations: [],
  tickets: [],
  rsvps: [],
  paymentMethods: [],
  invoices: [],
  usage: null,
};

function toErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err instanceof Error && err.message.trim()) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export function useBillingPageData(user: BillingUser | null, profile: BillingProfile) {
  const {
    org: rawOrgData,
    usage: rawUsage,
    userRole,
    isLoading: orgLoading,
    error: orgError,
    refresh: refreshOrg,
  } = useOrganization();

  const orgData = (rawOrgData as BillingOrganization | null) ?? null;

  const [loading, setLoading] = useState<boolean>(Boolean(user));
  const [error, setError] = useState<string | null>(null);
  const [billingData, setBillingData] = useState<BillingRecordsData>(EMPTY_BILLING_DATA);

  const pendingNonprofitId = (() => {
    const workspaceAccess = profile?.workspaceAccess;
    if (workspaceAccess?.accessState !== 'pending_member') return null;
    const raw = workspaceAccess.pendingNonprofitId ?? workspaceAccess.pending_nonprofit_id;
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  })();

  const isPendingMember = Boolean(pendingNonprofitId);

  const [pendingOrgSummary, setPendingOrgSummary] = useState<PendingMemberOrgBillingSummary | null>(
    null,
  );
  const [pendingSummaryLoading, setPendingSummaryLoading] = useState<boolean>(false);
  const [pendingSummaryError, setPendingSummaryError] = useState<string | null>(null);
  const [workspaceBillingSummary, setWorkspaceBillingSummary] =
    useState<WorkspaceBillingSummary | null>(null);
  const [workspaceSummaryLoading, setWorkspaceSummaryLoading] = useState<boolean>(false);
  const [workspaceSummaryError, setWorkspaceSummaryError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !pendingNonprofitId) {
      setPendingOrgSummary((prev) => (prev === null ? prev : null));
      setPendingSummaryError((prev) => (prev === null ? prev : null));
      setPendingSummaryLoading((prev) => (prev === false ? prev : false));
      return undefined;
    }

    let cancelled = false;
    setPendingSummaryLoading(true);
    setPendingSummaryError(null);
    void dashboardApi.fetchPendingMemberOrgBillingSummary(pendingNonprofitId).then((res) => {
      if (cancelled) return;
      setPendingSummaryLoading(false);
      if (res.data && !res.error) {
        setPendingOrgSummary(res.data as PendingMemberOrgBillingSummary);
        setPendingSummaryError(null);
      } else {
        setPendingOrgSummary(null);
        setPendingSummaryError(toErrorMessage(res.error, 'Could not load workspace preview.'));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, pendingNonprofitId]);

  useEffect(() => {
    if (!user || isPendingMember || !orgData?.id || !['admin', 'staff'].includes(userRole)) {
      setWorkspaceBillingSummary((prev) => (prev === null ? prev : null));
      setWorkspaceSummaryError((prev) => (prev === null ? prev : null));
      setWorkspaceSummaryLoading((prev) => (prev === false ? prev : false));
      return undefined;
    }

    let cancelled = false;
    setWorkspaceSummaryLoading(true);
    setWorkspaceSummaryError(null);
    void dashboardApi.fetchWorkspaceBillingSummary(orgData.id).then((res) => {
      if (cancelled) return;
      setWorkspaceSummaryLoading(false);
      if (res.data && !res.error) {
        setWorkspaceBillingSummary(res.data as WorkspaceBillingSummary);
        setWorkspaceSummaryError(null);
      } else {
        setWorkspaceBillingSummary(null);
        setWorkspaceSummaryError(
          toErrorMessage(res.error, 'Could not load workspace billing summary.'),
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, isPendingMember, orgData?.id, userRole]);

  const fetchBillingRecords = useCallback(
    async (force = false) => {
      if (!user) return;
      if (!force) setLoading(true);
      setError(null);

      try {
        const stripeCustomerId = orgData?.stripe_customer_id || profile?.stripe_customer_id || null;

        const [donationRes, ticketRes, rsvpRes, pmRes, invoiceRes] = await Promise.all([
          financialsApi.listDonorDonations(user.id),
          financialsApi.listDonorTickets(user.id),
          financialsApi.listDonorRsvps(user.id),
          stripeCustomerId
            ? financialsApi.getPaymentMethods(stripeCustomerId)
            : Promise.resolve({ data: [] }),
          stripeCustomerId
            ? financialsApi.getInvoices(stripeCustomerId)
            : Promise.resolve({ data: [] }),
        ]);

        setBillingData({
          donations: (donationRes?.data as BillingDonationRecord[] | null) ?? [],
          tickets: (ticketRes?.data as BillingTicketRecord[] | null) ?? [],
          rsvps: (rsvpRes?.data as BillingRsvpRecord[] | null) ?? [],
          paymentMethods: (pmRes?.data as BillingPaymentMethod[] | null) ?? [],
          invoices: (invoiceRes?.data as BillingInvoice[] | null) ?? [],
          usage: (rawUsage as Record<string, unknown> | null) ?? null,
        });
      } catch (err) {
        console.error('Billing records fetch error:', err);
        setError('Could not load billing records. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [user, profile?.stripe_customer_id, orgData?.stripe_customer_id, rawUsage],
  );

  useEffect(() => {
    if (user && !orgLoading) {
      void fetchBillingRecords();
    }
  }, [user, orgLoading, fetchBillingRecords]);

  const handleRefresh = useCallback(() => {
    void refreshOrg();
    void fetchBillingRecords(true);
    if (orgData?.id && !isPendingMember && ['admin', 'staff'].includes(userRole)) {
      setWorkspaceSummaryLoading(true);
      void dashboardApi
        .fetchWorkspaceBillingSummary(orgData.id)
        .then(({ data, error: summaryErr }) => {
          if (data && !summaryErr) {
            setWorkspaceBillingSummary(data as WorkspaceBillingSummary);
            setWorkspaceSummaryError(null);
          } else if (summaryErr) {
            setWorkspaceSummaryError(
              toErrorMessage(summaryErr, 'Could not load workspace billing summary.'),
            );
          }
        })
        .finally(() => setWorkspaceSummaryLoading(false));
    }
  }, [refreshOrg, fetchBillingRecords, orgData?.id, isPendingMember, userRole]);

  const hasPersonalGivingActivity =
    billingData.donations.length > 0 ||
    billingData.tickets.length > 0 ||
    billingData.rsvps.length > 0;

  const effectiveUserRole = (() => {
    if (isPendingMember) return 'pending_member';
    if (orgData && (userRole === 'admin' || userRole === 'staff')) {
      return userRole;
    }
    if (userRole === 'donor') {
      if (profile?.user_type === 'donor' || hasPersonalGivingActivity) {
        return 'donor';
      }
      return 'unaffiliated';
    }
    return orgData ? userRole : 'unaffiliated';
  })();

  const isGlobalLoading = loading || orgLoading;
  const globalError =
    error || (orgError ? toErrorMessage(orgError, 'Could not load organization context.') : null);

  return {
    orgData,
    effectiveUserRole,
    billingData,
    isPendingMember,
    pendingOrgSummary,
    pendingSummaryLoading,
    pendingSummaryError,
    workspaceBillingSummary,
    workspaceSummaryLoading,
    workspaceSummaryError,
    isGlobalLoading,
    globalError,
    handleRefresh,
  };
}
