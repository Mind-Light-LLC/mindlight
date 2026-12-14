import { useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton } from '@components/ui/glass';
import { useAuthSession } from '@contexts/AuthContext';
import { letterheadFrom } from '@lib/export/reportStandards';
import type { BoardPackDonation, BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { completedMonths } from './period';
import { prepareBoardPackage } from './prepareBoardPackage';
import type { PreparedBoardPackage } from './prepareBoardPackage';

/**
 * The board package door on Finance > Reporting > Board Reports (T402): pick
 * a completed month, prepare version 1 from the recorded transactions, gifts
 * and bank balance, then open it in the Studio to write the memo. Replaces
 * the generator card that printed fixed prose nobody could change.
 *
 * The preparation itself is loaded on the click (`prepareBoardPackage`), so
 * the report contract stays out of this bundle for everyone who never asks.
 */
export type BoardPackageCardProps = {
  nonprofit: Record<string, unknown> | null | undefined;
  transactions: readonly BoardPackTxn[];
  donations: readonly BoardPackDonation[];
  cash: {
    balance: number | null;
    asOf: string | null;
    currency: string | null;
    source?: 'accounts' | 'fund_register';
  };
  /** Open a saved report in the Studio. Absent until the Reports list carries the door. */
  onOpenReport?: ((artifactId: string) => void) | null;
  /** Test seam for the month list; defaults to the last six completed months. */
  now?: Date;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'failed'; message: string }
  | { kind: 'saved'; result: PreparedBoardPackage };

export default function BoardPackageCard({
  nonprofit,
  transactions,
  donations,
  cash,
  onOpenReport,
  now,
}: BoardPackageCardProps) {
  // The session hook, not the workspace hook: it has a default outside a
  // provider, so the card renders (and says sign in) wherever the tab does.
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const months = useMemo(() => completedMonths(now), [now]);
  const [monthKey, setMonthKey] = useState(months[0]?.key ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const month = months.find((m) => m.key === monthKey) ?? months[0];
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const letterhead = letterheadFrom(nonprofit ?? null);
  const preparer = letterhead.standards.preparer.name.trim();
  const reviewer = letterhead.standards.reviewer.name.trim();
  const canPrepare = Boolean(nonprofit?.id && actorId && month) && phase.kind !== 'preparing';

  const prepare = async () => {
    if (!nonprofit || !actorId || !month) return;
    setPhase({ kind: 'preparing' });
    try {
      const result = await prepareBoardPackage({
        nonprofit,
        actorId,
        month,
        transactions,
        donations,
        cash,
      });
      setPhase({ kind: 'saved', result });
    } catch (error) {
      setPhase({
        kind: 'failed',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'The board package could not be prepared. Keep the page open and try again.',
      });
    }
  };

  const saved = phase.kind === 'saved' ? phase.result : null;
  const figures = saved?.saved.doc.attrs.reporting.metrics.length ?? 0;

  return (
    <FinanceCard icon={BookOpen} title="Board package" data-testid="board-package-card">
      <p className={cardStyles.utility}>
        One completed month, prepared from your recorded transactions, gifts and{' '}
        {cash.source === 'fund_register' ? 'recorded fund balances' : 'bank balance'} into a
        document you edit before it leaves: the memo is yours to write, the figures stay linked to
        their records.{' '}
        {preparer && reviewer
          ? `Prepared by ${preparer}, reviewed by ${reviewer}, from Report standards.`
          : 'Name who prepares and reviews in Settings, Report standards, and the approval block fills itself.'}
      </p>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
        aria-busy={phase.kind === 'preparing' || undefined}
      >
        <CustomSelect
          aria-label="Reporting month"
          value={monthKey}
          options={months.map((m) => ({ value: m.key, label: m.label }))}
          disabled={phase.kind === 'preparing'}
          onChange={(ev) => {
            setMonthKey(ev.target.value);
            if (phase.kind !== 'preparing') setPhase({ kind: 'idle' });
          }}
          style={{ minWidth: 190 }}
        />
        <GlassButton disabled={!canPrepare} onClick={() => void prepare()}>
          {phase.kind === 'preparing' ? 'Preparing' : 'Prepare board package'}
        </GlassButton>
        {!actorId && (
          <span className={cardStyles.utility} style={{ margin: 0 }}>
            Sign in again before preparing a package.
          </span>
        )}
      </div>
      {phase.kind === 'preparing' && (
        <p role="status" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          Preparing from {transactions.length} transactions and {donations.length} gifts.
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
                Open it from the Grant reports list to write the memo and export.
              </span>
            )}
          </div>
        </div>
      )}
    </FinanceCard>
  );
}
