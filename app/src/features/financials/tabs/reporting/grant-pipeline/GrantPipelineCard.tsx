import { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { useAuthSession } from '@contexts/AuthContext';
import { letterheadFrom } from '@lib/export/reportStandards';
import { orgLocalDate } from '@lib/orgLocalDate';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { longDate } from './grantPipelineTables';
import { prepareGrantPipeline } from './prepareGrantPipeline';
import type { PreparedGrantPipeline } from './prepareGrantPipeline';

/**
 * The grant pipeline door on Finance > Reporting > Board Reports (T404): the
 * report is always as of today, so there is no period control; prepare
 * version 1 from the grants and programs recorded in the workspace, then
 * open it in the Studio. Reads load on the click.
 */
export type GrantPipelineCardProps = {
  nonprofit: Record<string, unknown> | null | undefined;
  currency: string | null;
  /** Open a saved report in the Studio. Absent until the Reports list carries the door. */
  onOpenReport?: ((artifactId: string) => void) | null;
  /** Test seam for the as-of day; defaults to now. */
  now?: Date;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'failed'; message: string }
  | { kind: 'saved'; result: PreparedGrantPipeline };

export default function GrantPipelineCard({
  nonprofit,
  currency,
  onOpenReport,
  now,
}: GrantPipelineCardProps) {
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const asOf = useMemo(() => orgLocalDate(now ?? new Date()), [now]);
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
      const result = await prepareGrantPipeline({ nonprofit, actorId, asOf, currency });
      setPhase({ kind: 'saved', result });
    } catch (error) {
      setPhase({
        kind: 'failed',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'The pipeline report could not be prepared. Keep the page open and try again.',
      });
    }
  };

  const saved = phase.kind === 'saved' ? phase.result : null;
  const figures = saved?.saved.doc.attrs.reporting.metrics.length ?? 0;

  return (
    <FinanceCard icon={Target} title="Grant pipeline status" data-testid="grant-pipeline-card">
      <p className={cardStyles.utility}>
        Every grant recorded in the workspace as of {longDate(asOf)}, by status and by deadline,
        with the requested amounts, into a document you edit before it leaves: the notes are yours
        to write, the figures stay linked to their records.{' '}
        {preparer && reviewer
          ? `Prepared by ${preparer}, reviewed by ${reviewer}, from Report standards.`
          : 'Name who prepares and reviews in Settings, Report standards, and the approval block fills itself.'}
      </p>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
        aria-busy={phase.kind === 'preparing' || undefined}
      >
        <GlassButton disabled={!canPrepare} onClick={() => void prepare()}>
          {phase.kind === 'preparing' ? 'Preparing' : 'Prepare pipeline report'}
        </GlassButton>
        {!actorId && (
          <span className={cardStyles.utility} style={{ margin: 0 }}>
            Sign in again before preparing a report.
          </span>
        )}
      </div>
      {phase.kind === 'preparing' && (
        <p role="status" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          Reading the grants and programs recorded in the workspace.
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
