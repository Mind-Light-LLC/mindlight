import { GlassButton as Button } from '@components/ui/glass';
import type { ReportEditorSession } from './useReportEditorSession';

/**
 * The line above the paper: what version this is, whether it is reviewed,
 * and the actions that change either. It carries the same words the editor
 * always showed at the bottom of the page ("Saved version 3", "Review
 * needed", "Unsaved changes") because the tests pin them and because a
 * person scanning the page reads state before content.
 */
export function ReportStatusStrip({
  session,
  onReload,
  canRefresh,
}: {
  session: ReportEditorSession;
  onReload: boolean;
  canRefresh: boolean;
}) {
  const { state, disabled, unsaved } = session;
  const meta = state.draft.attrs.reporting;
  const reviewed = meta.review.status === 'reviewed' && !state.dirty;
  return (
    <div className="report-status" role="status" aria-live="polite">
      <strong>
        {state.busy ||
          (state.dirty
            ? 'Unsaved changes'
            : unsaved
              ? 'Prepared draft'
              : `Saved version ${state.saved.version}`)}
      </strong>
      <span className={reviewed ? 'report-pill report-pill--ok' : 'report-pill report-pill--warn'}>
        {reviewed ? `Reviewed version ${state.saved.version}` : 'Review needed'}
      </span>
      <div className="report-controls report-status__actions" aria-label="Report actions">
        <Button
          size="sm"
          disabled={disabled || state.conflict || (!state.dirty && !state.retry && !unsaved)}
          onClick={() => void (state.retry ? state.retrySave() : state.save())}
        >
          {state.retry ? 'Retry save' : unsaved ? 'Save draft' : 'Save changes'}
        </Button>
        <Button
          tone="clear"
          size="sm"
          disabled={disabled || state.dirty || state.retry || unsaved || reviewed}
          onClick={() => void state.save('review')}
        >
          Mark reviewed
        </Button>
        {canRefresh && (
          <Button
            tone="clear"
            size="sm"
            disabled={disabled || state.dirty || state.retry}
            onClick={() => void state.refresh()}
          >
            Refresh source data
          </Button>
        )}
        {onReload && (state.conflict || state.retry) && (
          <Button tone="clear" size="sm" disabled={disabled} onClick={() => void state.reload()}>
            Load latest version
          </Button>
        )}
      </div>
    </div>
  );
}
