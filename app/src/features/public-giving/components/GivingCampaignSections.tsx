import React from 'react';
import type { GivingInterval } from '@api/domains/publicGiving';
import type { PublicGivingBundle } from '../hooks/usePublicGivingBundle';

export type GivingCampaignSectionsProps = {
  bundle: PublicGivingBundle;
  variant: string;
  selectedAmount: number;
  onSelectAmount: (n: number) => void;
  frequency: GivingInterval;
  onSelectFrequency: (f: GivingInterval) => void;
  onCheckout: () => void;
  checkoutBusy: boolean;
  donorEmail: string;
  donorName: string;
  onDonorEmail: (v: string) => void;
  onDonorName: (v: string) => void;
  stripeReady: boolean;
};

const FREQUENCY_OPTIONS: Array<{ value: GivingInterval; label: string }> = [
  { value: 'once', label: 'Once' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

const FREQUENCY_SUFFIX: Record<GivingInterval, string> = {
  once: '',
  monthly: ' every month',
  quarterly: ' every quarter',
  yearly: ' every year',
};

const heading: React.CSSProperties = {
  margin: '0 0 0.35rem',
  fontSize: '1.65rem',
  fontWeight: 700,
  letterSpacing: '-0.02em',
  color: '#0f172a',
};

export function GivingCampaignSections({
  bundle,
  variant,
  selectedAmount,
  onSelectAmount,
  frequency,
  onSelectFrequency,
  onCheckout,
  checkoutBusy,
  donorEmail,
  donorName,
  onDonorEmail,
  onDonorName,
  stripeReady,
}: GivingCampaignSectionsProps) {
  const np = bundle.nonprofit;
  const c = bundle.campaign;
  const goal = Number(c.goal) || 0;
  const raised = Number(c.raised) || 0;
  const pct = goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
  const tiers = Array.isArray(c.donation_tiers) ? (c.donation_tiers as unknown[]) : [];

  const storyFirst = variant === 'story_first';
  const thermometerFirst = variant === 'thermometer_first';
  const entitiesFirst = variant === 'entities_first';

  const goalBlock = (
    <section style={{ marginBottom: '1.25rem' }}>
      <div
        style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', marginBottom: '0.35rem' }}
      >
        Progress
      </div>
      <div
        style={{
          height: '10px',
          borderRadius: '999px',
          background: 'rgba(15,23,42,0.08)',
          overflow: 'hidden',
        }}
      >
        <div style={{ width: `${pct}%`, height: '100%', background: '#D4AF37' }} />
      </div>
      <div style={{ marginTop: '0.45rem', fontSize: '0.85rem', color: '#334155' }}>
        ${raised.toLocaleString()} raised
        {goal > 0 ? ` · $${goal.toLocaleString()} goal` : null}
        {goal > 0 ? ` · ${pct}%` : null}
      </div>
    </section>
  );

  const storyBlock = (
    <section style={{ marginBottom: '1.25rem' }}>
      <h1 style={heading}>{String(c.name || 'Campaign')}</h1>
      {np.tagline ? (
        <p style={{ margin: '0 0 0.5rem', fontSize: '0.88rem', color: '#64748b' }}>{np.tagline}</p>
      ) : null}
      {c.description ? (
        <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.65, color: '#334155' }}>
          {String(c.description)}
        </p>
      ) : null}
      {c.impact_statement ? (
        <p
          style={{
            margin: '0.75rem 0 0',
            fontSize: '0.88rem',
            lineHeight: 1.55,
            color: '#475569',
            fontStyle: 'italic',
          }}
        >
          {String(c.impact_statement)}
        </p>
      ) : null}
    </section>
  );

  const entitiesBlock =
    bundle.entities.length > 0 ? (
      <section style={{ marginBottom: '1.25rem' }}>
        <div
          style={{
            fontSize: '0.78rem',
            fontWeight: 600,
            color: '#64748b',
            marginBottom: '0.45rem',
          }}
        >
          Where your gift goes
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.1rem', color: '#334155', fontSize: '0.86rem' }}>
          {bundle.entities.map((e) => (
            <li key={`${e.entity_type}:${e.entity_id}`} style={{ marginBottom: '0.35rem' }}>
              <strong>{e.label}</strong>
              {e.subtitle ? <span> — {e.subtitle}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  const tiersBlock =
    tiers.length > 0 ? (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.85rem' }}>
        {tiers.map((t, idx) => {
          const tier = t as Record<string, unknown>;
          const amt = Number(tier.amount ?? tier.value ?? 0);
          if (!Number.isFinite(amt) || amt <= 0) return null;
          const active = selectedAmount === amt;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectAmount(amt)}
              style={{
                padding: '0.35rem 0.65rem',
                borderRadius: '999px',
                border: active ? '2px solid #D4AF37' : '1px solid rgba(148,163,184,0.65)',
                background: active ? 'rgba(212,175,55,0.12)' : '#fff',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              ${amt}
            </button>
          );
        })}
      </div>
    ) : null;

  const frequencyBlock = (
    <div style={{ marginBottom: '0.85rem' }}>
      <div
        style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', marginBottom: '0.35rem' }}
      >
        Frequency
      </div>
      <div
        role="radiogroup"
        aria-label="Gift frequency"
        style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}
      >
        {FREQUENCY_OPTIONS.map((opt) => {
          const active = frequency === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelectFrequency(opt.value)}
              style={{
                padding: '0.35rem 0.7rem',
                borderRadius: '999px',
                border: active ? '2px solid #D4AF37' : '1px solid rgba(148,163,184,0.65)',
                background: active ? 'rgba(212,175,55,0.12)' : '#fff',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {frequency !== 'once' ? (
        <p style={{ margin: '0.4rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
          Repeats automatically. Cancel any time from the receipt email.
        </p>
      ) : null}
    </div>
  );

  const checkoutBlock = (
    <section style={{ marginTop: '0.5rem' }}>
      {frequencyBlock}
      <div
        style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748b', marginBottom: '0.35rem' }}
      >
        Amount (USD)
      </div>
      <input
        type="number"
        min={1}
        step={1}
        value={selectedAmount}
        onChange={(ev) => onSelectAmount(Number(ev.target.value))}
        style={{
          width: '100%',
          maxWidth: '220px',
          padding: '0.5rem 0.65rem',
          borderRadius: '12px',
          border: '1px solid rgba(15,23,42,0.12)',
          marginBottom: '0.65rem',
        }}
      />
      {tiersBlock}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxWidth: '360px' }}>
        <input
          placeholder="Your name (optional)"
          value={donorName}
          onChange={(e) => onDonorName(e.target.value)}
          style={{
            padding: '0.45rem 0.55rem',
            borderRadius: '10px',
            border: '1px solid rgba(15,23,42,0.12)',
          }}
        />
        <input
          placeholder="Email (optional)"
          type="email"
          value={donorEmail}
          onChange={(e) => onDonorEmail(e.target.value)}
          style={{
            padding: '0.45rem 0.55rem',
            borderRadius: '10px',
            border: '1px solid rgba(15,23,42,0.12)',
          }}
        />
        <button
          type="button"
          disabled={!stripeReady || checkoutBusy || selectedAmount < 1}
          onClick={onCheckout}
          style={{
            padding: '0.65rem 1rem',
            borderRadius: '14px',
            border: 'none',
            background: stripeReady ? '#635BFF' : '#94a3b8',
            color: '#fff',
            fontWeight: 700,
            cursor: stripeReady && !checkoutBusy ? 'pointer' : 'not-allowed',
          }}
        >
          {stripeReady
            ? `Give $${Number.isFinite(selectedAmount) ? selectedAmount.toLocaleString() : 0}${FREQUENCY_SUFFIX[frequency]}`
            : 'Stripe Connect required'}
        </button>
      </div>
      {!stripeReady ? (
        <p style={{ marginTop: '0.65rem', fontSize: '0.78rem', color: '#b45309' }}>
          This nonprofit has not finished Stripe Connect setup yet — card gifts are paused until
          they enable payouts in Mind Light.
        </p>
      ) : null}
    </section>
  );

  const orderMain = entitiesFirst
    ? [entitiesBlock, storyBlock, goalBlock, checkoutBlock]
    : storyFirst
      ? [storyBlock, goalBlock, entitiesBlock, checkoutBlock]
      : thermometerFirst
        ? [goalBlock, storyBlock, entitiesBlock, checkoutBlock]
        : [storyBlock, goalBlock, entitiesBlock, checkoutBlock];

  return <>{orderMain}</>;
}
