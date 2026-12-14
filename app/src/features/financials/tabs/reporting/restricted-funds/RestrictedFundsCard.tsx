import { useMemo, useState } from 'react';
import { Landmark } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton } from '@components/ui/glass';
import { useAuthSession } from '@contexts/AuthContext';
import { letterheadFrom } from '@lib/export/reportStandards';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { prepareRestrictedFunds } from './prepareRestrictedFunds';
import type { PreparedRestrictedFunds } from './prepareRestrictedFunds';
import { fiscalPeriods, type DonationLike, type InflowLike } from './restrictedFundsModel';

/**
 * The restricted funds door on Finance > Reporting > Board Reports (T402): pick
 * the fiscal period, prepare version 1 from recorded receipts, the Funds
 * register and recorded releases, then open it in the Studio. Reads load on the click.
 */
export type RestrictedFundsCardProps = {
  nonprofit: Record<string, unknown> | null | undefined;
  transactions: readonly InflowLike[];
  donations: readonly DonationLike[];
  currency: string | null;
  /** Open a saved report in the Studio. Absent until the Reports list carries the door. */
  onOpenReport?: ((artifactId: string) => void) | null;
  /** Test seam for the period list; defaults to now. */
  now?: Date;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'failed'; message: string }
  | { kind: 'saved'; result: PreparedRestrictedFunds };

export default function RestrictedFundsCard({
  nonprofit,
  transactions,
  donations,
  currency,
  onOpenReport,
  now,
}: RestrictedFundsCardProps) {
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const fiscalMonth = Number(nonprofit?.fiscal_year_start_month);
  const periods = useMemo(() => fiscalPeriods(fiscalMonth, now), [fiscalMonth, now]);
  const [periodKey, setPeriodKey] = useState(periods[0]?.key ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const period = periods.find((p) => p.key === periodKey) ?? periods[0];
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const letterhead = letterheadFrom(nonprofit ?? null);
  const preparer = letterhead.standards.preparer.name.trim();
  const reviewer = letterhead.standards.reviewer.name.trim();
  const canPrepare = Boolean(nonprofit?.id && actorId && period) && phase.kind !== 'preparing';

  const prepare = async () => {
    if (!nonprofit || !actorId || !period) return;
    setPhase({ kind: 'preparing' });
    try {
      const result = await prepareRestrictedFunds({
        nonprofit,
        actorId,
        period,
        transactions,
        donations,
        currency,
      });
      setPhase({ kind: 'saved', result });
    } catch (error) {
      setPhase({
        kind: 'failed',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'The funds report could not be prepared. Keep the page open and try again.',
      });
    }
  };

  const saved = phase.kind === 'saved' ? phase.result : null;
  const figures = saved?.saved.doc.attrs.reporting.metrics.length ?? 0;

  return (
    <FinanceCard icon={Landmark} title="Restricted funds" data-testid="restricted-funds-card">
      <p className={cardStyles.utility}>
        Net assets with donor restrictions rolled forward over the fiscal period, by restriction
        class and by named fund, into a document you edit before it leaves: the notes on
        restrictions and releases are yours to write, the figures stay linked to their records.{' '}
        {preparer && reviewer
          ? `Prepared by ${preparer}, reviewed by ${reviewer}, from Report standards.`
          : 'Name who prepares and reviews in Settings, Report standards, and the approval block fills itself.'}
      </p>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
        aria-busy={phase.kind === 'preparing' || undefined}
      >
        <CustomSelect
          aria-label="Fiscal period"
          value={periodKey}
          options={periods.map((p) => ({ value: p.key, label: p.label }))}
          disabled={phase.kind === 'preparing'}
          onChange={(ev) => {
            setPeriodKey(ev.target.value);
            if (phase.kind !== 'preparing') setPhase({ kind: 'idle' });
          }}
          style={{ minWidth: 220 }}
        />
        <GlassButton disabled={!canPrepare} onClick={() => void prepare()}>
          {phase.kind === 'preparing' ? 'Preparing' : 'Prepare restricted funds'}
        </GlassButton>
        {!actorId && (
          <span className={cardStyles.utility} style={{ margin: 0 }}>
            Sign in again before preparing a report.
          </span>
        )}
      </div>
      {phase.kind === 'preparing' && (
        <p role="status" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          Reading the Funds register, recorded releases, {transactions.length} transactions and{' '}
          {donations.length} gifts.
        </p>
      )}
      {phase.kind === 'failed' && (
        <p role="alert" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          {phase.message}
        </p>
      )}
      {saved && (
        <div role="status" style={{ marginTop: '0.75rem' }}>
          <p className={cardStyles.utility} style={{ margin: 0 }}>
            <strong style={{ color: 'var(--ml-color-text-primary)' }}>
              Saved version {saved.saved.version}: {saved.saved.doc.attrs.reporting.title}.
            </strong>{' '}
            {figures} figures linked to records
            {saved.issues.length
              ? `, ${saved.issues.length} ${saved.issues.length === 1 ? 'gap' : 'gaps'} to read before it leaves.`
              : ', no gaps.'}
          </p>
          {saved.issues.length > 0 && (
            <ul
              className={cardStyles.utility}
              style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}
            >
              {saved.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: '0.6rem' }}>
            {onOpenReport ? (
              <GlassButton
                tone="clear"
                size="sm"
                onClick={() => onOpenReport(saved.saved.artifactId)}
              >
                Open in the Studio
              </GlassButton>
            ) : (
              <span className={cardStyles.utility} style={{ margin: 0 }}>
                Open it from the Reports list to write the notes and export.
              </span>
            )}
          </div>
        </div>
      )}
    </FinanceCard>
  );
}
