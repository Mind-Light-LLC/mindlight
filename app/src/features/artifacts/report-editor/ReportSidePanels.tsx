import { GlassButton as Button } from '@components/ui/glass';
import { citationIntegrity } from '../citations/citationMarks';
import type { ReportSnapshot, SavedReportRevision } from '../reporting/types';
import type { ReportEditorSession } from './useReportEditorSession';

/**
 * The right rail of the Studio: where the figures came from and how they
 * stand, how the saved version leaves, and what has happened to it. Every
 * number here is read from the document and the saved revision; nothing is
 * fetched, so the rail can never disagree with the paper beside it.
 */
const STATE_LABEL: Record<string, string> = {
  complete: 'complete',
  missing: 'missing',
  partial: 'partial',
  failed: 'failed',
  stale: 'stale',
  estimated: 'estimated',
  'not-applicable': 'not applicable',
};

function sourceSummary(draft: ReportSnapshot): string {
  const sources = draft.attrs.reporting.sources;
  if (!sources.length)
    return 'No source records. Add spending and supporting evidence to complete this report.';
  const counts = new Map<string, number>();
  for (const source of sources) counts.set(source.state, (counts.get(source.state) ?? 0) + 1);
  const parts = [...counts.entries()].map(([state, n]) => `${n} ${STATE_LABEL[state] ?? state}`);
  const latest = sources.reduce(
    (max, s) => (s.observedAt > max ? s.observedAt : max),
    sources[0].observedAt,
  );
  return `${sources.length} source ${sources.length === 1 ? 'record' : 'records'} (${parts.join(', ')}), last captured ${formatStamp(latest)}.`;
}

function formatStamp(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso;
  return new Date(time).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ReportSourcesPanel({ draft }: { draft: ReportSnapshot }) {
  const meta = draft.attrs.reporting;
  const citations = citationIntegrity(draft);
  const gaps = meta.metrics.flatMap((metric) =>
    metric.provenance.gaps.map((gap) => ({ metric: metric.label, ...gap })),
  );
  const blocking = gaps.filter((gap) => gap.severity === 'blocking').length;
  const estimates = meta.metrics.filter(
    (metric) => metric.state === 'estimated' || metric.role === 'derived',
  ).length;
  return (
    <section className="report-panel" aria-label="Sources">
      <h3 className="report-panel__title">Sources</h3>
      <p className="report-note">{sourceSummary(draft)}</p>
      <ul className="report-facts">
        <li>
          <strong>{meta.metrics.length}</strong> recorded{' '}
          {meta.metrics.length === 1 ? 'figure' : 'figures'}
          {estimates ? `, ${estimates} derived or estimated` : ''}.
        </li>
        {citations.total > 0 && (
          <li>
            <strong>{citations.total}</strong> cited{' '}
            {citations.total === 1 ? 'statement' : 'statements'}, {citations.stale} edited since
            citation.
          </li>
        )}
        {gaps.length > 0 && (
          <li className={blocking ? 'report-fact--warn' : undefined}>
            <strong>{gaps.length}</strong> {gaps.length === 1 ? 'gap' : 'gaps'} in provenance
            {blocking ? `, ${blocking} blocking` : ''}.
          </li>
        )}
      </ul>
      {meta.sources.length > 0 && (
        <details>
          <summary>Recorded evidence</summary>
          <ul className="report-facts">
            {meta.sources.map((source) => (
              <li key={source.id}>
                Record {source.recordId}: {STATE_LABEL[source.state] ?? source.state}, captured{' '}
                {formatStamp(source.observedAt)}.
                {source.evidenceRef
                  ? ` Evidence: ${source.evidenceRef}.`
                  : ' Supporting evidence was not recorded.'}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function ReportExportPanel({
  session,
  onOpenDrawer,
}: {
  session: ReportEditorSession;
  onOpenDrawer: () => void;
}) {
  const { state, unsaved, canExport, exportReport } = session;
  const meta = state.draft.attrs.reporting;
  return (
    <section className="report-panel" aria-label="Export">
      <h3 className="report-panel__title">Export</h3>
      <div className="report-controls" aria-label="Report downloads">
        <Button
          tone="clear"
          size="sm"
          disabled={!canExport}
          onClick={() => void exportReport('preview')}
        >
          Preview PDF
        </Button>
        <Button size="sm" disabled={!canExport} onClick={onOpenDrawer}>
          Export
        </Button>
      </div>
      <p className="report-note">
        {state.dirty || state.retry
          ? 'Save your changes before previewing or downloading.'
          : unsaved
            ? 'Save this prepared draft before previewing or downloading.'
            : 'PDF, Word or Excel of this saved version. Choose the sections and check the sources before it leaves.'}
      </p>
      <p className="report-note">Export font: Liberation Sans. Logo: {meta.brand.logo.state}.</p>
    </section>
  );
}

export function ReportTrailPanel({ saved }: { saved: SavedReportRevision }) {
  const review = saved.doc.attrs.reporting.review;
  return (
    <section className="report-panel" aria-label="Trail">
      <h3 className="report-panel__title">Trail</h3>
      <ul className="report-trail">
        {saved.version >= 1 ? (
          <li>
            Version {saved.version} saved <span>{formatStamp(saved.savedAt)}</span>
          </li>
        ) : (
          <li>
            Prepared draft, not yet saved <span>nothing recorded until the first save</span>
          </li>
        )}
        {review.status === 'reviewed' && review.reviewedRevision !== null && (
          <li>
            Version {review.reviewedRevision} reviewed <span>{formatStamp(review.reviewedAt)}</span>
          </li>
        )}
        {review.status === 'changes-required' && (
          <li>
            Changes required <span>{formatStamp(review.reviewedAt)}</span>
          </li>
        )}
      </ul>
      <p className="report-note">
        Exports and approvals join this trail as the organization&apos;s record once the report
        contract carries them; until then the saved versions are the record.
      </p>
    </section>
  );
}
