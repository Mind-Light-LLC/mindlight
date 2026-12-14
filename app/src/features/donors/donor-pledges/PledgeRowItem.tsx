import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { PledgeWithInstallments, RecordPledgePaymentInput } from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { InstallmentList } from './InstallmentList';
import {
  formatDay,
  formatMoney,
  nextDueInstallment,
  pledgeHealth,
  pledgeHealthLabel,
  pledgeProgress,
  type PledgeHealth,
} from './pledgeModel';

interface PledgeRowItemProps {
  pledge: PledgeWithInstallments;
  saving: boolean;
  onRecordPayment: (input: RecordPledgePaymentInput) => void;
  onCancel: (pledgeId: string) => void;
}

const HEALTH_COLORS: Record<PledgeHealth, string> = {
  complete: T.success,
  closed: T.muted,
  overdue: T.danger,
  dueSoon: T.warning,
  onTrack: T.muted,
};

/** A hairline progress bar. Received over promised, nothing else encoded. */
function ProgressBar({ fraction, color }: { fraction: number; color: string }) {
  return (
    <div
      style={{
        height: '3px',
        borderRadius: '999px',
        background: T.inkWash,
        overflow: 'hidden',
        marginTop: '0.45rem',
      }}
    >
      <div style={{ width: `${Math.round(fraction * 100)}%`, height: '100%', background: color }} />
    </div>
  );
}

/**
 * One pledge, at the density of an AttentionCard: name, one context line, a
 * thin progress bar, a derived status word. The schedule and every payment
 * affordance live behind the expand, so a list of twenty pledges stays a list.
 */
export function PledgeRowItem({ pledge, saving, onRecordPayment, onCancel }: PledgeRowItemProps) {
  const [open, setOpen] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const health = pledgeHealth(pledge, pledge.installments);
  const next = nextDueInstallment(pledge.installments);
  const color = HEALTH_COLORS[health];

  return (
    <div
      style={{
        padding: '0.7rem 1rem',
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.45rem',
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <span style={{ paddingTop: '0.15rem' }}>
            {open ? (
              <ChevronDown size={13} color={T.muted} />
            ) : (
              <ChevronRight size={13} color={T.muted} />
            )}
          </span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <span style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800, color: T.ink }}>
              {pledge.donor_name || 'Unnamed donor'}
            </span>
            <span
              style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: T.muted }}
            >
              Promised{' '}
              <span style={{ color: T.ink, fontWeight: 800 }}>
                {formatMoney(pledge.total_amount)}
              </span>{' '}
              · {formatMoney(pledge.received_amount)} received
              {next && health !== 'closed' ? ` · next ${formatDay(next.due_date)}` : ''}
              {pledge.campaign ? ` · ${pledge.campaign}` : ''}
            </span>
          </span>
        </button>
        <span
          style={{
            flexShrink: 0,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            fontSize: '0.68rem',
            fontWeight: 800,
            color,
            border: `1px solid ${T.borderSubtle}`,
            whiteSpace: 'nowrap',
          }}
        >
          {pledgeHealthLabel(health, pledge.status)}
        </span>
      </div>

      <ProgressBar fraction={pledgeProgress(pledge)} color={color} />

      {open ? (
        <>
          <InstallmentList
            installments={pledge.installments}
            saving={saving}
            onRecord={(installmentId, amount, receivedOn) =>
              onRecordPayment({ pledgeId: pledge.id, installmentId, amount, receivedOn })
            }
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              marginTop: '0.6rem',
              paddingTop: '0.5rem',
              borderTop: `1px solid ${T.borderSubtle}`,
            }}
          >
            {confirmingCancel ? (
              <>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: T.muted }}>
                  Cancel this pledge? It leaves the list but stays on record.
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onCancel(pledge.id)}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: '999px',
                    border: `1px solid ${T.borderStrong}`,
                    background: 'transparent',
                    color: T.danger,
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    cursor: saving ? 'not-allowed' : 'pointer',
                  }}
                >
                  {saving ? 'Cancelling' : 'Yes, cancel it'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(false)}
                  style={{
                    padding: '0.25rem 0.5rem',
                    border: 'none',
                    background: 'transparent',
                    color: T.muted,
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Keep it
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingCancel(true)}
                style={{
                  padding: '0.25rem 0',
                  border: 'none',
                  background: 'transparent',
                  color: T.muted,
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel pledge
              </button>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default PledgeRowItem;
