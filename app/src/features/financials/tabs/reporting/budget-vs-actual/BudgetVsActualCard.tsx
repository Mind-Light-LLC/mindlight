import { useState } from 'react';
import { Scale } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { useAuthSession } from '@contexts/AuthContext';
import { letterheadFrom } from '@lib/export/reportStandards';
import type { BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { prepareBudgetVsActual } from './prepareBudgetVsActual';
import type { PreparedBudgetVsActual } from './prepareBudgetVsActual';

/**
 * The Budget vs Actual door on Finance > Reporting > Board Reports (T402):
 * prepare version 1 from the active budget and the recorded expenses in its
 * period, then open it in the Studio to write the variance notes. The
 * preparation and its reads load on the click (`prepareBudgetVsActual`), so
 * the budget reads and the report contract stay out of this bundle.
 */
export type BudgetVsActualCardProps = {
  nonprofit: Record<string, unknown> | null | undefined;
  transactions: readonly BoardPackTxn[];
  currency: string | null;
  /** Open a saved report in the Studio. Absent until the Reports list carries the door. */
  onOpenReport?: ((artifactId: string) => void) | null;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'failed'; message: string }
  | { kind: 'saved'; result: PreparedBudgetVsActual };

export default function BudgetVsActualCard({
  nonprofit,
  transactions,
  currency,
  onOpenReport,
}: BudgetVsActualCardProps) {
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const letterhead = letterheadFrom(nonprofit ?? null);
  const preparer = letterhead.standards.preparer.name.trim();
  const reviewer = letterhead.standards.reviewer.name.trim();
  const canPrepare = Boolean(nonprofit?.id && actorId) && phase.kind !== 'preparing';

  const prepare = async () => {
    if (!nonprofit || !actorId) return;
    setPhase({ kind: 'preparing' });
    try {
      const result = await prepareBudgetVsActual({ nonprofit, actorId, transactions, currency });
      setPhase({ kind: 'saved', result });
    } catch (error) {
      setPhase({
        kind: 'failed',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'The budget report could not be prepared. Keep the page open and try again.',
      });
    }
  };

  const saved = phase.kind === 'saved' ? phase.result : null;
  const figures = saved?.saved.doc.attrs.reporting.metrics.length ?? 0;

  return (
    <FinanceCard icon={Scale} title="Budget vs Actual" data-testid="budget-vs-actual-card">
      <p className={cardStyles.utility}>
        The active budget against the expenses recorded in its period, one row per program, into a
        document you edit before it leaves: the variance notes are yours to write, the figures stay
        linked to their records.{' '}
        {preparer && reviewer
          ? `Prepared by ${preparer}, reviewed by ${reviewer}, from Report standards.`
          : 'Name who prepares and reviews in Settings, Report standards, and the approval block fills itself.'}
      </p>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
        aria-busy={phase.kind === 'preparing' || undefined}
      >
        <GlassButton disabled={!canPrepare} onClick={() => void prepare()}>
          {phase.kind === 'preparing' ? 'Preparing' : 'Prepare Budget vs Actual'}
        </GlassButton>
        {!actorId && (
          <span className={cardStyles.utility} style={{ margin: 0 }}>
            Sign in again before preparing a report.
          </span>
        )}
      </div>
      {phase.kind === 'preparing' && (
        <p role="status" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          Reading the active budget and {transactions.length} transactions.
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
