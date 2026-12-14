import React, { useMemo, useState } from 'react';
import { GlassCard } from '@components/ui/glass';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import { PledgesPanel } from './PledgesPanel';
import { RecurringPanel } from './RecurringPanel';
import { usePledges } from './usePledges';
import { commitmentTotals, formatDay, formatMoney } from './pledgeModel';
import { deriveOneTimeGifts, oneTimeGiftTotals } from './recurringModel';

interface CommitmentsViewProps {
  donations: unknown[];
  nonprofitId?: string;
}

type Mode = 'pledges' | 'recurring' | 'gifts';

const MODES: { id: Mode; label: string }[] = [
  { id: 'pledges', label: 'Pledges' },
  { id: 'recurring', label: 'Recurring' },
  { id: 'gifts', label: 'Gifts' },
];

function GiftsPanel({ donations }: { donations: unknown[] }) {
  const gifts = useMemo(() => deriveOneTimeGifts(donations), [donations]);
  const totals = useMemo(() => oneTimeGiftTotals(gifts), [gifts]);

  if (gifts.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: T.muted }}>
        No one-time gifts recorded yet.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <p style={{ margin: 0, fontSize: '0.76rem', fontWeight: 700, color: T.muted }}>
        {totals.count} one-time {totals.count === 1 ? 'gift' : 'gifts'} ·{' '}
        {formatMoney(totals.totalAmount)} received
      </p>
      {gifts.map((g) => (
        <div
          key={g.key}
          style={{
            padding: '0.65rem 0.9rem',
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: T.muted }}>
            <strong style={{ display: 'block', fontSize: '0.88rem', color: T.ink }}>
              {g.donorName}
            </strong>
            <strong style={{ color: T.ink }}>{formatMoney(g.amount)}</strong> one-time gift
            {g.campaign ? ` · ${g.campaign}` : ''}
          </span>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: T.muted }}>
            {formatDay(g.day)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function CommitmentsView({ donations, nonprofitId }: CommitmentsViewProps) {
  const [mode, setMode] = useState<Mode>('pledges');
  const { pledges, loading, saving, error, createPledge, recordPayment, cancelPledge } =
    usePledges(nonprofitId);
  const totals = useMemo(() => commitmentTotals(pledges), [pledges]);

  return (
    <GlassCard accent={DONORS_ACCENT} padding="1.2rem 1.4rem">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '0.85rem',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: T.ink }}>
            Commitments
          </h3>
          <p
            style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', fontWeight: 600, color: T.muted }}
          >
            {pledges.length > 0
              ? `${formatMoney(totals.committed)} committed · ${formatMoney(totals.received)} received · ${formatMoney(totals.outstanding)} outstanding · read by Finances as receivables`
              : 'Pledges, recurring gifts and one-time gifts as three segments of one record. Read by Finances as receivables.'}
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Commitment kinds"
          style={{
            display: 'inline-flex',
            padding: '2px',
            gap: '2px',
            borderRadius: '999px',
            background: T.inkWash,
            border: `1px solid ${T.borderSubtle}`,
          }}
        >
          {MODES.map((opt) => {
            const active = opt.id === mode;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(opt.id)}
                style={{
                  padding: '0.28rem 0.85rem',
                  borderRadius: '999px',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: active ? DONORS_ACCENT : 'transparent',
                  color: active ? ON_ACCENT : T.muted,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p style={{ margin: '0 0 0.6rem', fontSize: '0.76rem', fontWeight: 700, color: T.danger }}>
          {error}
        </p>
      ) : null}

      {mode === 'pledges' ? (
        <PledgesPanel
          pledges={pledges}
          error={error}
          loading={loading}
          saving={saving}
          nonprofitId={nonprofitId}
          onCreate={createPledge}
          onRecordPayment={recordPayment}
          onCancel={cancelPledge}
        />
      ) : mode === 'recurring' ? (
        <RecurringPanel donations={donations} />
      ) : (
        <GiftsPanel donations={donations} />
      )}
    </GlassCard>
  );
}

export default CommitmentsView;
