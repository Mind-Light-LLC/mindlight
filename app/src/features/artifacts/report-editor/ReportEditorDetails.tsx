import { GlassButton as Button } from '@components/ui/glass';
import { generateText } from '@tiptap/core';
import { citationIntegrity } from '../citations/citationMarks';
import { projectSavedReport } from '../reporting/projectReport';
import { createReportExtensions, metricText } from './extensions';
import type { useReportDraft } from './useReportDraft';

export function ReportEditorDetails({ state }: { state: ReturnType<typeof useReportDraft> }) {
  const meta = state.draft.attrs.reporting;
  const citations = citationIntegrity(state.draft);
  const gaps = (
    projectSavedReport({ ...state.saved, doc: state.draft }, 'pdf').value?.issues ?? []
  ).filter((issue) => !issue.startsWith('Report fonts:'));
  for (const metric of meta.metrics)
    for (const gap of metric.provenance.gaps)
      gaps.push(`${metric.label} (${gap.severity}): ${gap.statement} ${gap.remedy ?? ''}`);
  return (
    <>
      <div className="report-note">
        {gaps.map((issue, index) => (
          <p key={`${index}:${issue}`}>{issue}</p>
        ))}
        {citations.total > 0 && (
          <p>
            {citations.total} cited {citations.total === 1 ? 'statement' : 'statements'};{' '}
            {citations.stale} edited since citation. Source verification is still required.
          </p>
        )}
      </div>
      {state.proposal && (
        <section className="report-proposal" aria-label="Source refresh proposal">
          <h3>Review updated source data</h3>
          <p>Apply this proposed source snapshot, then review the report again.</p>
          <details>
            <summary>Read proposed narrative</summary>
            <p style={{ whiteSpace: 'pre-wrap' }}>
              {generateText(
                state.proposal,
                createReportExtensions(() => state.proposal ?? state.draft),
              )}
            </p>
          </details>
          <ul>
            {state.proposal.attrs.reporting.metrics.map((metric) => (
              <li key={metric.id}>
                {metricText(metric)}. Previously:{' '}
                {meta.metrics.find((m) => m.id === metric.id)?.value ?? 'Not recorded'}.
              </li>
            ))}
          </ul>
          <div className="report-controls">
            <Button
              disabled={Boolean(state.busy || state.incoming || state.conflict)}
              onClick={() => void state.save('refresh', state.proposal ?? state.draft)}
            >
              Apply source refresh
            </Button>
            <Button
              tone="clear"
              disabled={Boolean(state.busy || state.incoming || state.retry)}
              onClick={() => state.setProposal(null)}
            >
              Discard proposal
            </Button>
          </div>
        </section>
      )}
      {state.latest && (
        <section className="report-proposal" aria-label="Latest saved version">
          <h3>Saved version {state.latest.version}</h3>
          <p>{state.latest.doc.attrs.reporting.title}. Replacing discards your local edits.</p>
          <div className="report-controls">
            <Button
              disabled={Boolean(state.busy || state.incoming)}
              onClick={() => state.latest && state.accept(state.latest)}
            >
              Replace with latest version
            </Button>
            <Button tone="clear" onClick={() => state.setLatest(null)}>
              Keep my draft
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
