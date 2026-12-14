import { EXPENSE_CATEGORIES, REQUEST_STATUSES, REVIEWABLE_STATUSES, fmtCents } from './helpers';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
export type RequestCardProps = {
  request: {
    id: string;
    status?: string;
    category?: string;
    description?: string;
    expense_date?: string | null;
    submittedBy?: string;
    amount?: number;
  };
  reviewing?: boolean;
  onApprove?: (requestId: string) => Promise<void>;
  onDeny?: (requestId: string) => Promise<void>;
};

// ─── Request History Card ──────────────────────────────────────────
export const RequestCard = ({ request, reviewing, onApprove, onDeny }: RequestCardProps) => {
  const status = REQUEST_STATUSES[request.status] || REQUEST_STATUSES.submitted;
  const StatusIcon = status.icon;
  const cat =
    EXPENSE_CATEGORIES.find((c) => c.id === request.category) ||
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
  const canReview =
    Boolean(onApprove && onDeny) && REVIEWABLE_STATUSES.has(String(request.status || ''));

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        padding: '1rem 1.25rem',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        borderRadius: '16px',
        border: '1px solid rgba(0,0,0,0.04)',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          background: `${cat.color}10`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '1.1rem',
          flexShrink: 0,
        }}
      >
        {cat.label.split(' ')[0]}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '0.85rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            marginBottom: '0.15rem',
          }}
        >
          {request.description}
        </div>
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-muted, #888)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span>
            {request.expense_date
              ? new Date(request.expense_date).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })
              : '—'}
          </span>
          <span
            style={{
              width: '3px',
              height: '3px',
              borderRadius: '50%',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
            }}
          />
          <span>{request.submittedBy}</span>
        </div>
      </div>
      <span
        style={{
          fontSize: '0.65rem',
          fontWeight: '700',
          padding: '0.3rem 0.6rem',
          borderRadius: '8px',
          background: status.bg,
          color: status.color,
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
          display: 'flex',
          alignItems: 'center',
          gap: '0.3rem',
        }}
      >
        <StatusIcon size={11} /> {status.label}
      </span>
      <div
        style={{
          fontSize: '0.9rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          minWidth: '70px',
          textAlign: 'right',
        }}
      >
        {fmtCents(request.amount)}
      </div>
      {canReview ? (
        <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
          <button
            type="button"
            disabled={reviewing}
            onClick={() => void onApprove?.(request.id)}
            aria-label={`Approve ${request.description || 'expense request'}`}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: 8,
              border: '1px solid rgba(34, 197, 94,0.35)',
              background: 'rgba(34, 197, 94,0.12)',
              color: '#059669',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: reviewing ? 'wait' : 'pointer',
            }}
          >
            Approve
          </button>
          <button
            type="button"
            disabled={reviewing}
            onClick={() => void onDeny?.(request.id)}
            aria-label={`Deny ${request.description || 'expense request'}`}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: 8,
              border: '1px solid rgba(239,68,68,0.35)',
              background: 'rgba(239,68,68,0.08)',
              color: 'var(--ml-color-danger, #b91c1c)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: reviewing ? 'wait' : 'pointer',
            }}
          >
            Deny
          </button>
        </div>
      ) : null}
    </div>
  );
};
