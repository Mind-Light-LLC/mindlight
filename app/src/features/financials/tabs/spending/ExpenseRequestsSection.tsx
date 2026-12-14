import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { MessageCircle } from 'lucide-react';
import { financialsApi } from '@api/domains/financials';
import { SurfaceState } from '@components/ui/SurfaceState';
import { statusAfterDecision } from '@api/domains/approvals';
import { usePromptDialog } from '@components/ui/PromptDialog';

import {
  EXPENSE_SUBMISSION_ERROR,
  fmtCents,
  type ExpenseRequestInput,
} from './expense-requests-section/helpers';
import { QuickSubmitForm } from './expense-requests-section/QuickSubmitForm';
import {
  RequestHistory,
  type RequestHistoryProps,
} from './expense-requests-section/RequestHistory';

import {
  FINANCIAL_ACCENT_SURFACE,
  FINANCIAL_NEUTRAL_SURFACE,
} from '../../theme/financialGlassTheme';
const ExpenseRequestsSection = ({ nonprofitId }: { nonprofitId: string }) => {
  const { user } = useAuth();
  const askReason = usePromptDialog();
  const [requests, setRequests] = useState<RequestHistoryProps['requests']>([]);
  const [filterStatus, setFilterStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setLoadError(null);
    const { data, error } = await financialsApi.listExpenseRequests(nonprofitId);
    if (error) {
      setRequests([]);
      setLoadError(error.message || 'Expense requests could not be loaded.');
    } else {
      setRequests(Array.isArray(data) ? data : []);
    }
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSubmit = async (formData: ExpenseRequestInput): Promise<void> => {
    const { data, error } = await financialsApi.createExpenseRequest({
      nonprofit_id: nonprofitId,
      submitted_by: user?.id,
      ...formData,
    });
    if (error || typeof data?.id !== 'string' || !data.id) {
      throw new Error(error?.message || EXPENSE_SUBMISSION_ERROR);
    }
    setRequests((prev) => [data, ...prev]);
  };

  // The RPC returns approval state, not the row: update only the status it set.
  const applyDecision = (requestId: string, status: string) =>
    setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status } : r)));

  const handleApprove = async (requestId: string) => {
    if (!user?.id) return;
    setReviewError(null);
    setReviewingId(requestId);
    const { data, error } = await financialsApi.approveExpenseRequest(nonprofitId, requestId);
    setReviewingId(null);
    if (error || !data) {
      setReviewError(error?.message || 'Could not approve request');
      return;
    }
    applyDecision(requestId, statusAfterDecision(data, 'submitted'));
  };

  const handleDeny = async (requestId: string) => {
    if (!user?.id) return;
    setReviewError(null);
    const reason = await askReason({
      title: 'Reason for denying',
      message: 'The requester sees this reason. It is required to deny a request.',
      confirmLabel: 'Deny request',
      validate: (value) => (value.trim() ? undefined : 'Enter a reason.'),
    });
    if (!reason?.trim()) return;
    setReviewingId(requestId);
    const { data, error } = await financialsApi.rejectExpenseRequest(
      nonprofitId,
      requestId,
      reason,
    );
    setReviewingId(null);
    if (error || !data) {
      setReviewError(error?.message || 'Could not deny request');
      return;
    }
    applyDecision(requestId, statusAfterDecision(data, 'submitted'));
  };

  const filteredRequests =
    filterStatus === 'all' ? requests : requests.filter((r) => r.status === filterStatus);

  const pendingCount = requests.filter((r) =>
    ['submitted', 'under_review'].includes(r.status),
  ).length;
  const pendingAmount = requests
    .filter((r) => ['submitted', 'under_review'].includes(r.status))
    .reduce((s, r) => s + (r.amount || 0), 0);
  const approvedAmount = requests
    .filter((r) => r.status === 'approved')
    .reduce((s, r) => s + (r.amount || 0), 0);
  const reimbursedAmount = requests
    .filter((r) => r.status === 'reimbursed')
    .reduce((s, r) => s + (r.amount || 0), 0);

  if (loadError) {
    return (
      <SurfaceState
        state="error"
        title="Expense requests could not load"
        message={loadError}
        retry={() => void fetchData()}
      />
    );
  }

  if (loading)
    return (
      <div
        style={{ textAlign: 'center', padding: '4rem', color: 'var(--ml-color-text-muted, #888)' }}
      >
        <div style={{ fontSize: '0.9rem', fontWeight: '600' }}>Loading expense requests...</div>
      </div>
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div
        style={{
          ...FINANCIAL_ACCENT_SURFACE,
          border: '1px solid rgba(34, 197, 94,0.15)',
          borderRadius: '20px',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'rgba(34, 197, 94,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MessageCircle size={20} color="#22c55e" />
        </div>
        <div>
          <div
            style={{
              fontSize: '0.88rem',
              fontWeight: '700',
              color: '#22c55e',
              marginBottom: '0.15rem',
            }}
          >
            Need to get reimbursed? Just fill out the form below.
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ml-color-text-muted, #15803d)' }}>
            Submit your expense, attach a receipt, and your admin will be notified for approval.
            Approved requests become Inbox match targets when a payment lands.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
        <div
          style={{
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            border: '1px solid rgba(0,0,0,0.06)',
            borderRadius: '20px',
            padding: '1.25rem',
          }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '600',
              marginBottom: '0.3rem',
            }}
          >
            Pending Approval
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {fmtCents(pendingAmount)}
          </div>
          <div
            style={{
              fontSize: '0.68rem',
              color: '#f59e0b',
              fontWeight: '600',
              marginTop: '0.2rem',
            }}
          >
            {pendingCount} request{pendingCount !== 1 ? 's' : ''} waiting
          </div>
        </div>
        <div
          style={{
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            border: '1px solid rgba(0,0,0,0.06)',
            borderRadius: '20px',
            padding: '1.25rem',
          }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '600',
              marginBottom: '0.3rem',
            }}
          >
            Approved
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: '800', color: '#22c55e' }}>
            {fmtCents(approvedAmount)}
          </div>
          <div
            style={{
              fontSize: '0.68rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '600',
              marginTop: '0.2rem',
            }}
          >
            Ready for Inbox match when payment lands
          </div>
        </div>
        <div
          style={{
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            border: '1px solid rgba(0,0,0,0.06)',
            borderRadius: '20px',
            padding: '1.25rem',
          }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '600',
              marginBottom: '0.3rem',
            }}
          >
            Reimbursed
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {fmtCents(reimbursedAmount)}
          </div>
          <div
            style={{
              fontSize: '0.68rem',
              color: 'var(--ml-color-text-muted, #888)',
              fontWeight: '600',
              marginTop: '0.2rem',
            }}
          >
            All-time paid out
          </div>
        </div>
      </div>

      <QuickSubmitForm onSubmit={handleSubmit} nonprofitId={nonprofitId} />

      <RequestHistory
        requests={filteredRequests}
        filterStatus={filterStatus}
        onFilterChange={setFilterStatus}
        reviewingId={reviewingId}
        reviewError={reviewError}
        canReview={Boolean(user?.id)}
        onApprove={handleApprove}
        onDeny={handleDeny}
      />
    </div>
  );
};

export default ExpenseRequestsSection;
