import React from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import NothingKnownNote from './can-we-operate/NothingKnownNote';
import OperateRow from './can-we-operate/OperateRow';
import FinanceCard from './FinanceCard';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import {
  deriveDaysCashOnHand,
  daysCashIsTrustworthy,
  type DaysCashInput,
} from '../utils/daysCashOnHand';

export interface CanWeOperateCardProps extends DaysCashInput {
  /** Any expense history at all. Without it there is no denominator. */
  hasExpenseHistory: boolean;
  /** True when a cash or transaction read FAILED. */
  readFailed?: boolean;
  /** Opens Settings > Integrations. Rendered as the connect CTA when absent data is real. */
  onConnectBooks?: () => void;
  /** True only when the recorded cash balances can be combined. */
  balancesKnown?: boolean;
  /** In-kind revenue recorded, used to detect the half-picture case. */
  nonCashRevenue?: number;
  /** Provenance triggers required by the design manifest (financials.runway, financials.cashPosition). */
  explainDays?: React.ReactNode;
  explainCash?: React.ReactNode;
  /** Money expected within 30 days. */
  pendingRevenue?: number;
  /** When the balance was last synced, shown only while a balance is shown. */
  lastSyncedLabel?: string;
  /** Number of restricted grants/funds holding restricted cash, for the bar denominator note. */
  restrictedGrantCount?: number;
  /** Opens the Funds tab from the restricted-cash denominator note. */
  onOpenFunds?: () => void;
}

const money = (n: number): string =>
  `$${Math.round(n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

/** Stencil: never invent $0 as a real balance before a connect/sync. */
const moneyOrDash = (n: number, known: boolean): string => (known ? money(n) : '—');

/**
 * The band needs WORDS, not only a colour. The retired runway tile said "Below
 * 6mo threshold" or "Healthy runway"; replacing that with a green or red number
 * would drop the meaning for anyone who cannot distinguish them.
 */
const BAND_LABEL: Record<string, string> = {
  healthy: 'Healthy reserve',
  watch: 'Below the 180 day guideline',
  critical: 'Below the 90 day floor',
  unknown: '',
};

const BAND_COLOR: Record<string, string> = {
  healthy: 'var(--ml-finance-series-2)',
  watch: 'var(--ml-color-warning)',
  critical: 'var(--ml-color-danger)',
  unknown: 'var(--ml-color-text-muted)',
};

const CanWeOperateCard = ({
  hasExpenseHistory,
  balancesKnown = false,
  nonCashRevenue = 0,
  explainDays,
  explainCash,
  pendingRevenue = 0,
  lastSyncedLabel,
  restrictedGrantCount = 0,
  onOpenFunds,
  readFailed = false,
  onConnectBooks,
  ...input
}: CanWeOperateCardProps) => {
  const result = deriveDaysCashOnHand(input);
  const trust = daysCashIsTrustworthy({
    hasExpenseHistory,
    nonCashRevenue,
    nonCashExpenses: input.nonCashExpenses ?? 0,
  });

  const known = balancesKnown;
  const showNumber = known && !readFailed && trust.trustworthy && result.days !== null;
  const unavailableReason = readFailed
    ? 'Resolve the read failure before using days cash on hand.'
    : !known
      ? 'Cash balances are not yet known. Days cash on hand fills in once balances are recorded in Funds or a bank is linked.'
      : (trust.reason ??
        'No cash spending recorded in the last six months, so there is no burn to count days against.');
  // When balances are known but the days figure is withheld, lead with the
  // dollar figure that IS known rather than a sentence alone. Every card with
  // known cash shows one number.
  const showAvailable = known && !readFailed && !showNumber;
  const totalCash = Math.max(0, input.cashAndEquivalents);
  const restrictedCash = Math.max(0, input.donorRestrictedCash ?? 0);
  const unrestrictedPct =
    totalCash > 0 ? Math.min(100, Math.round((result.availableToOperate / totalCash) * 100)) : 100;
  const restrictedPct = Math.max(0, 100 - unrestrictedPct);

  const caption =
    result.nonCashShare > 0
      ? `Cash basis, excludes ${money(input.nonCashExpenses ?? 0)} non-cash`
      : undefined;

  return (
    <FinanceCard
      icon={Clock}
      title="Can we operate"
      afterTitle={showNumber ? explainDays : undefined}
      trailing={caption}
    >
      {readFailed ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            gap: '0.5rem',
            alignItems: 'flex-start',
            fontSize: '0.82rem',
            color: 'var(--ml-color-text-muted)',
            marginBottom: '0.85rem',
          }}
        >
          <AlertTriangle size={15} aria-hidden style={{ color: 'var(--ml-color-danger)' }} />
          <span>
            Some balances could not be loaded. This is a read failure, not an empty account; figures
            below may be incomplete until it resolves.
          </span>
        </div>
      ) : null}

      {!known && !hasExpenseHistory ? (
        <NothingKnownNote
          onConnectBooks={readFailed ? undefined : onConnectBooks}
          explain={explainDays}
        />
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.75rem', alignItems: 'center' }}>
          <div style={{ minWidth: '215px', flex: '1 1 215px' }}>
            {showNumber ? (
              <>
                <div>
                  <span
                    style={{
                      fontSize: '3.4rem',
                      fontWeight: 800,
                      letterSpacing: '-0.035em',
                      lineHeight: 1,
                      fontVariantNumeric: 'tabular-nums',
                      color: BAND_COLOR[result.band],
                    }}
                  >
                    {result.days}
                  </span>{' '}
                  <span
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 600,
                      color: 'var(--ml-color-text-muted)',
                    }}
                  >
                    days cash
                  </span>
                </div>
                <p
                  style={{
                    margin: '0.35rem 0 0',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: BAND_COLOR[result.band],
                  }}
                >
                  {BAND_LABEL[result.band]}
                </p>
                <p
                  style={{
                    margin: '0.15rem 0 0',
                    fontSize: '0.78rem',
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  Unrestricted cash against cash operating expense
                </p>
              </>
            ) : (
              /* One calm sentence, no icon: the dashes on the rows already say
                 nothing is known, and the read-failure alert above is the one
                 line that earns a warning mark. The provenance trigger sits
                 here, with the reason, rather than in the title. */
              <div
                role="note"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                  alignItems: 'flex-start',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                  color: 'var(--ml-color-text-muted)',
                  maxWidth: '42ch',
                }}
              >
                {showAvailable ? (
                  <div>
                    <span
                      style={{
                        fontSize: '2.4rem',
                        fontWeight: 800,
                        letterSpacing: '-0.035em',
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'var(--ml-finance-series-2)',
                      }}
                    >
                      {money(result.availableToOperate)}
                    </span>{' '}
                    <span style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                      available to operate
                    </span>
                  </div>
                ) : null}
                <span>
                  {unavailableReason}
                  {explainDays ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        verticalAlign: 'middle',
                        marginLeft: '0.3rem',
                      }}
                    >
                      {explainDays}
                    </span>
                  ) : null}
                </span>
                {onConnectBooks && !hasExpenseHistory && !readFailed ? (
                  <button
                    type="button"
                    onClick={onConnectBooks}
                    style={{
                      border: 'none',
                      borderRadius: '999px',
                      padding: '0.45rem 1rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#fff',
                      background: FINANCIAL_TAB_ACCENT,
                      cursor: 'pointer',
                    }}
                  >
                    Connect books or bank
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <div style={{ flex: '1 1 250px', minWidth: '250px' }}>
            <OperateRow
              label="Cash and equivalents"
              value={moneyOrDash(input.cashAndEquivalents, known)}
              after={explainCash}
            />
            {lastSyncedLabel && known ? (
              <p
                style={{
                  margin: '0.1rem 0 0.35rem',
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                {lastSyncedLabel}
              </p>
            ) : null}
            <OperateRow
              label="Less donor restricted"
              value={known ? `-${money(input.donorRestrictedCash ?? 0)}` : '—'}
              tone="var(--ml-color-warning)"
            />
            <OperateRow
              label="Available to operate"
              value={moneyOrDash(result.availableToOperate, known)}
              tone="var(--ml-finance-series-2)"
            />
            <OperateRow
              label="Cash burn, monthly"
              value={moneyOrDash(result.monthlyBurn, hasExpenseHistory)}
            />
            {pendingRevenue > 0 ? (
              <OperateRow label="Expected within 30 days" value={`+${money(pendingRevenue)}`} />
            ) : null}
            {known && !readFailed ? (
              <div
                data-testid="operate-restriction-bar"
                style={{
                  marginTop: '0.65rem',
                  paddingTop: '0.55rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    marginBottom: '0.3rem',
                  }}
                >
                  <span style={{ color: 'var(--ml-finance-series-2)' }}>
                    Unrestricted {money(result.availableToOperate)}
                  </span>
                  <span style={{ color: 'var(--ml-color-text-muted)' }}>
                    Restricted {money(restrictedCash)}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    height: '8px',
                    borderRadius: '999px',
                    overflow: 'hidden',
                    background: 'var(--ml-color-border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: `${unrestrictedPct}%`,
                      background: 'var(--ml-finance-series-2)',
                    }}
                  />
                  {restrictedPct > 0 ? (
                    <div
                      style={{
                        width: `${restrictedPct}%`,
                        background: 'var(--ml-color-warning)',
                      }}
                    />
                  ) : null}
                </div>
                <p
                  style={{
                    margin: '0.35rem 0 0',
                    fontSize: '0.73rem',
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  Of {money(totalCash)} cash and equivalents.
                  {restrictedCash > 0
                    ? restrictedGrantCount > 0
                      ? ` Restricted funds are held across ${restrictedGrantCount} ${restrictedGrantCount === 1 ? 'fund' : 'funds'}.`
                      : ' Restricted funds are held for donor-designated purposes.'
                    : ' All recorded cash is unrestricted.'}
                  {onOpenFunds ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={onOpenFunds}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          fontSize: '0.73rem',
                          fontWeight: 700,
                          color: 'var(--ml-finance-series-2)',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                        }}
                      >
                        See fund balances
                      </button>
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </FinanceCard>
  );
};

export default CanWeOperateCard;
