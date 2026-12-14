import { CheckCircle2 } from 'lucide-react';
import { colors } from '@styles/tokens';
import type { FinancialPosition, StatementSectionResult } from '../../utils/statementsModel';
import { ACCENT, CARD, money } from './styles';
import type { FiscalPeriod } from './PeriodPicker';

type Props = {
  position: FinancialPosition;
  active: FiscalPeriod | null;
  closing: boolean;
  closeError: string | null;
  onClose: () => void;
};

function SectionBlock({ sec }: { sec: StatementSectionResult }) {
  return (
    <div style={{ marginBottom: '1.1rem' }}>
      <div
        style={{
          fontSize: '0.65rem',
          textTransform: 'uppercase',
          letterSpacing: '0.09em',
          fontWeight: 800,
          color: 'var(--ml-color-text-muted, #888)',
          paddingBottom: '0.45rem',
          borderBottom: '1px solid rgba(0,0,0,0.07)',
        }}
      >
        {sec.label}
      </div>
      {sec.lines.length === 0 ? (
        <p
          style={{
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted, #999)',
            margin: '0.55rem 0 0',
          }}
        >
          No classified lines in this section for the period.
        </p>
      ) : (
        sec.lines.map((l) => (
          <div
            key={l.accountId}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1rem',
              padding: '0.45rem 0',
              borderBottom: '1px solid rgba(0,0,0,0.035)',
              fontSize: '0.82rem',
              color: 'var(--ml-color-text-muted, #555)',
            }}
          >
            <span>{l.label}</span>
            <span
              style={{
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 700,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            >
              {money(l.amount)}
            </span>
          </div>
        ))
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          paddingTop: '0.5rem',
          fontSize: '0.85rem',
          fontWeight: 800,
        }}
      >
        <span>Total {sec.label.toLowerCase()}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(sec.total)}</span>
      </div>
    </div>
  );
}

export default function StatementDetailCards({
  position,
  active,
  closing,
  closeError,
  onClose,
}: Props) {
  if (!position.derivable) {
    return (
      <div style={{ ...CARD, background: 'rgba(245,158,11,0.04)' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 0.35rem' }}>
          Statement figures withheld
        </h3>
        <p
          style={{
            fontSize: '0.82rem',
            color: 'var(--ml-color-text-muted, #666)',
            margin: 0,
            lineHeight: 1.55,
          }}
        >
          Gaps above must be resolved in your accounting system before a board-ready statement can
          be shown. Prefer a blank sheet over a plausible wrong number.
        </p>
      </div>
    );
  }

  const { activity } = position;

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.85rem 1rem',
          borderRadius: '12px',
          fontSize: '0.8rem',
          background: `${ACCENT}12`,
          border: `1px solid ${ACCENT}33`,
          color: colors.success,
        }}
      >
        <CheckCircle2 size={15} />
        <span>
          Trial balance is loaded and balances: debits {money(position.totalDebit)} against credits{' '}
          {money(position.totalCredit)}.
          {active?.status === 'draft'
            ? ' Close the period to freeze these figures.'
            : ` This period is ${active?.status}.`}
        </span>
        {active?.status === 'draft' && (
          <button
            type="button"
            onClick={onClose}
            disabled={closing}
            style={{
              fontFamily: 'inherit',
              marginLeft: 'auto',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '0.35rem 0.75rem',
              borderRadius: '8px',
              border: `1px solid ${ACCENT}`,
              background: 'transparent',
              color: colors.success,
              cursor: closing ? 'wait' : 'pointer',
            }}
          >
            {closing ? 'Closing…' : 'Close period'}
          </button>
        )}
      </div>

      {closeError && (
        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '12px',
            fontSize: '0.8rem',
            background: 'rgba(239,68,68,0.07)',
            border: '1px solid rgba(239,68,68,0.2)',
            color: colors.error,
          }}
        >
          {closeError}
        </div>
      )}

      <div style={CARD}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 0.15rem' }}>
          Statement of Financial Position
        </h3>
        <p
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #888)',
            margin: '0 0 1.1rem',
          }}
        >
          Management basis, not audited. As of {active?.period_end?.slice(0, 10) ?? '—'}.
        </p>

        {[position.assets, position.liabilities, position.netAssets].map((sec) => (
          <SectionBlock key={sec.section} sec={sec} />
        ))}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0.7rem 0.9rem',
            borderRadius: '10px',
            background: position.balances ? `${ACCENT}10` : 'rgba(239,68,68,0.08)',
            fontSize: '0.82rem',
            fontWeight: 800,
            color: position.balances ? '#059669' : 'var(--ml-color-danger, #b91c1c)',
          }}
        >
          <span>
            {position.balances
              ? 'Assets equal liabilities plus net assets'
              : 'Assets do not equal liabilities plus net assets'}
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {money(position.totalAssets)} / {money(position.totalLiabilitiesAndNetAssets)}
          </span>
        </div>
      </div>

      <div style={CARD}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 0.15rem' }}>
          Statement of Activities
        </h3>
        <p
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #888)',
            margin: '0 0 1.1rem',
          }}
        >
          Period activity from the same trial balance
          {active?.period_start && active?.period_end
            ? ` · ${active.period_start.slice(0, 10)} to ${active.period_end.slice(0, 10)}`
            : ''}
          . Management basis, not audited.
        </p>

        <SectionBlock sec={activity.revenue} />
        <SectionBlock sec={activity.expenses} />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0.7rem 0.9rem',
            borderRadius: '10px',
            background: `${ACCENT}10`,
            fontSize: '0.82rem',
            fontWeight: 800,
            color: '#059669',
          }}
        >
          <span>Change in net assets</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {money(activity.changeInNetAssets)}
          </span>
        </div>
      </div>
    </>
  );
}
