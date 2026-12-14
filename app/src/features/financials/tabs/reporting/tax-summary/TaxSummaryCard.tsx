import { useMemo, useState } from 'react';
import { FileCheck } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { GlassButton } from '@components/ui/glass';
import { useAuthSession } from '@contexts/AuthContext';
import { letterheadFrom } from '@lib/export/reportStandards';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { prepareTaxSummary } from './prepareTaxSummary';
import type { PreparedTaxSummary } from './prepareTaxSummary';
import type { TaxGiftLike } from './taxSummaryModel';
import { defaultTaxYear, taxYears } from './taxYears';

/**
 * The tax summary door on Finance > Reporting (T404, IRS half): pick the
 * calendar year, prepare version 1 from the recorded gifts, then open it in
 * the Studio. Replaces the fixed jsPDF print under Settings > Export & reports.
 * The preparation itself is loaded on the click.
 */
export type TaxSummaryCardProps = {
  nonprofit: Record<string, unknown> | null | undefined;
  donations: readonly TaxGiftLike[];
  currency: string | null;
  /** Open a saved report in the Studio. Absent until the Reports list carries the door. */
  onOpenReport?: ((artifactId: string) => void) | null;
  /** Test seam for the year list; defaults to now. */
  now?: Date;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'failed'; message: string }
  | { kind: 'saved'; result: PreparedTaxSummary };

export default function TaxSummaryCard({
  nonprofit,
  donations,
  currency,
  onOpenReport,
  now,
}: TaxSummaryCardProps) {
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const years = useMemo(() => taxYears(now), [now]);
  const [yearKey, setYearKey] = useState(defaultTaxYear(years)?.key ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const chosen = years.find((y) => y.key === yearKey) ?? defaultTaxYear(years);
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const letterhead = letterheadFrom(nonprofit ?? null);
  const preparer = letterhead.standards.preparer.name.trim();
  const reviewer = letterhead.standards.reviewer.name.trim();
  const canPrepare = Boolean(nonprofit?.id && actorId && chosen) && phase.kind !== 'preparing';

  const prepare = async () => {
    if (!nonprofit || !actorId || !chosen) return;
    setPhase({ kind: 'preparing' });
    try {
      const result = await prepareTaxSummary({
        nonprofit,
        actorId,
        year: chosen.year,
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
            : 'The tax summary could not be prepared. Keep the page open and try again.',
      });
    }
  };

  const saved = phase.kind === 'saved' ? phase.result : null;
  const figures = saved?.saved.doc.attrs.reporting.metrics.length ?? 0;

  return (
    <FinanceCard icon={FileCheck} title="Tax summary" data-testid="tax-summary-card">
      <p className={cardStyles.utility}>
        One calendar year of recorded gifts: totals, what was recorded as deductible, cash against
        noncash, distinct donors, and the gifts at the IRS acknowledgment and appraisal thresholds,
        into a document you edit before it leaves. The notes are yours to write; the figures stay
        linked to their records.{' '}
        {preparer && reviewer
          ? `Prepared by ${preparer}, reviewed by ${reviewer}, from Report standards.`
          : 'Name who prepares and reviews in Settings, Report standards, and the approval block fills itself.'}
      </p>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
        aria-busy={phase.kind === 'preparing' || undefined}
      >
        <CustomSelect
          aria-label="Tax year"
          value={yearKey}
          options={years.map((y) => ({ value: y.key, label: y.label }))}
          disabled={phase.kind === 'preparing'}
          onChange={(ev) => {
            setYearKey(ev.target.value);
            if (phase.kind !== 'preparing') setPhase({ kind: 'idle' });
          }}
          style={{ minWidth: 160 }}
        />
        <GlassButton disabled={!canPrepare} onClick={() => void prepare()}>
          {phase.kind === 'preparing' ? 'Preparing' : 'Prepare tax summary'}
        </GlassButton>
        {!actorId && (
          <span className={cardStyles.utility} style={{ margin: 0 }}>
            Sign in again before preparing a report.
          </span>
        )}
      </div>
      {phase.kind === 'preparing' && (
        <p role="status" className={cardStyles.utility} style={{ margin: '0.75rem 0 0' }}>
          Preparing from {donations.length} recorded gifts.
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
