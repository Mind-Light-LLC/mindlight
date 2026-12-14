import { Send, Clock } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { REQUEST_STATUSES } from './helpers';
import { RequestCard } from './RequestCard';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
type RequestRow = {
  id: string;
  status?: string;
  category?: string;
  description?: string;
  expense_date?: string | null;
  submittedBy?: string;
  amount?: number;
};

export type RequestHistoryProps = {
  requests: RequestRow[];
  filterStatus: string;
  onFilterChange: (status: string) => void;
  reviewingId: string | null;
  reviewError: string | null;
  canReview: boolean;
  onApprove: (requestId: string) => Promise<void>;
  onDeny: (requestId: string) => Promise<void>;
};

export const RequestHistory = ({
  requests,
  filterStatus,
  onFilterChange,
  reviewingId,
  reviewError,
  canReview,
  onApprove,
  onDeny,
}: RequestHistoryProps) => (
  <div
    style={{
      background: FINANCIAL_NEUTRAL_SURFACE.background,
      border: '1px solid rgba(0,0,0,0.06)',
      borderRadius: '24px',
      padding: '2rem',
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.5rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            background: 'rgba(34,197,94,0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Clock size={22} color="#22c55e" />
        </div>
        <div>
          <h3
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              margin: 0,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            Request History
          </h3>
          <p
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #888)',
              margin: '0.15rem 0 0 0',
            }}
          >
            Approve to open an Inbox match target; deny closes the request
          </p>
        </div>
      </div>
      <CustomSelect
        variant="inline"
        value={filterStatus}
        onChange={(e) => onFilterChange(e.target.value)}
      >
        <option value="all">All Requests</option>
        {Object.entries(REQUEST_STATUSES).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </CustomSelect>
    </div>

    {reviewError ? (
      <div
        style={{
          marginBottom: '0.75rem',
          fontSize: '0.78rem',
          fontWeight: 600,
          color: 'var(--ml-color-danger, #b91c1c)',
        }}
      >
        {reviewError}
      </div>
    ) : null}

    {requests.length > 0 ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {requests.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            reviewing={reviewingId === r.id}
            onApprove={canReview ? onApprove : undefined}
            onDeny={canReview ? onDeny : undefined}
          />
        ))}
      </div>
    ) : (
      <div
        style={{
          textAlign: 'center',
          padding: '2.5rem',
          background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.03))',
          borderRadius: '20px',
          border: '2px dashed rgba(0,0,0,0.08)',
        }}
      >
        <Send size={32} color="#22c55e" style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
        <h4
          style={{
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            margin: '0 0 0.4rem',
          }}
        >
          No Requests Yet
        </h4>
        <p style={{ fontSize: '0.82rem', color: 'var(--ml-color-text-muted, #888)', margin: 0 }}>
          Submit your first expense above and it will appear here.
        </p>
      </div>
    )}
  </div>
);
