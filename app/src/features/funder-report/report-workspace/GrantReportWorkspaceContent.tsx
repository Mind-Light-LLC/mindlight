import { GlassButton as Button } from '@components/ui/glass';
import {
  ReportEditor,
  ReportEditorSaveError,
  type DocumentThemeStatus,
  type ReportSaveRequest,
  type ReportSnapshot,
  type SavedReportRevision,
} from '@features/artifacts';
import { GrantReportSetup } from './ui/GrantReportSetup';
import type { GrantChoice, SetupFields } from './ui/types';
import type { Letterhead } from '@lib/export/reportStandards';
import { downloadSavedReport, previewSavedReport } from './reportDownloads';
import type { ReportListItem } from './workspaceModel';

interface ReportWorkspaceHeaderProps {
  title: string;
  description: string;
  actionLabel: string;
  actionDisabled: boolean;
  actionTone?: 'clear' | 'primary';
  onAction: () => void;
}

interface WorkspaceState {
  /** Settings > Report standards, derived once; null prints the document as it always did. */
  letterhead: Letterhead | null;
  grants: readonly GrantChoice[];
  theme: DocumentThemeStatus;
  fields: SetupFields;
  file: File | null;
  revision: SavedReportRevision | null;
  reports: readonly ReportListItem[];
  listState: 'loading' | 'ready' | 'error';
  listError: string;
  error: string;
  busy: string;
  dirty: boolean;
  prepared: boolean;
  grantsLoading: boolean;
  grantsError: string | null;
}

interface WorkspaceActions {
  onStart(): void;
  onBackToList(): void;
  onPrepare(): void;
  onReopen(artifactId: string): void;
  onSave(input: ReportSaveRequest): Promise<SavedReportRevision>;
  onRefresh?: () => Promise<ReportSnapshot>;
  onReload(artifactId: string): Promise<SavedReportRevision>;
  onLeaveEditor(): void;
  onRevisionChange(revision: SavedReportRevision): void;
  onDirtyChange(dirty: boolean): void;
  onFieldsChange(fields: SetupFields): void;
  onFile(file: File | null): void;
  onLoadReports(): void;
}

export interface GrantReportWorkspaceContentProps {
  view: 'list' | 'new' | 'editor';
  state: WorkspaceState;
  actions: WorkspaceActions;
}

function ReportWorkspaceHeader({
  title,
  description,
  actionLabel,
  actionDisabled,
  actionTone = 'clear',
  onAction,
}: ReportWorkspaceHeaderProps) {
  const action =
    actionTone === 'clear' ? (
      <Button tone="clear" size="sm" disabled={actionDisabled} onClick={onAction}>
        {actionLabel}
      </Button>
    ) : (
      <Button disabled={actionDisabled} onClick={onAction}>
        {actionLabel}
      </Button>
    );

  return (
    <div className="grant-report-workspace__header">
      <div className="grant-report-workspace__heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

export function GrantReportWorkspaceContent({
  view,
  state,
  actions,
}: GrantReportWorkspaceContentProps) {
  const { revision } = state;

  if (view === 'editor' && revision)
    return (
      <section aria-label="Reports" className="grant-report-workspace">
        <ReportWorkspaceHeader
          title={revision.doc?.attrs?.reporting?.title || 'Report'}
          description="Recorded figures stay linked to their sources. Narrative remains editable here."
          actionLabel="Back to reports"
          actionDisabled={state.dirty || revision.version === 0}
          onAction={actions.onLeaveEditor}
        />
        {revision.version === 0 && (
          <p role="status" className="grant-report-workspace__status">
            Save this prepared draft before opening another report.
          </p>
        )}
        {state.error && (
          <p role="alert" className="grant-report-workspace__error">
            {state.error}
          </p>
        )}
        <ReportEditor
          revision={revision}
          onSave={actions.onSave}
          onPreview={async (saved) => {
            if (saved.version < 1)
              throw new ReportEditorSaveError(
                'invalid',
                'Save this draft before previewing the PDF.',
              );
            return previewSavedReport(saved, state.letterhead);
          }}
          onExport={async (saved, format) => {
            if (saved.version < 1)
              throw new ReportEditorSaveError('invalid', 'Save this draft before downloading it.');
            await downloadSavedReport(saved, format, state.letterhead);
          }}
          letterhead={state.letterhead}
          onRefresh={state.prepared ? actions.onRefresh : undefined}
          onReload={() => actions.onReload(revision.artifactId)}
          onRevisionChange={actions.onRevisionChange}
          onDirtyChange={actions.onDirtyChange}
        />
      </section>
    );

  if (view === 'new')
    return (
      <section aria-label="Reports" className="grant-report-workspace">
        <ReportWorkspaceHeader
          title="Prepare a grant report"
          description="This creates an editable management draft. It is not yet a recipient-approved form."
          actionLabel="Back to reports"
          actionDisabled={Boolean(state.busy)}
          onAction={actions.onBackToList}
        />
        {state.grantsLoading || state.theme.loading ? (
          <p role="status" className="grant-report-workspace__status">
            Checking report sources and branding.
          </p>
        ) : null}
        {state.grantsError && (
          <p role="alert" className="grant-report-workspace__error">
            Awarded grants could not be loaded. {state.grantsError}
          </p>
        )}
        {state.error && (
          <p role="alert" className="grant-report-workspace__error">
            {state.error}
          </p>
        )}
        {!state.grantsLoading && !state.grantsError && (
          <GrantReportSetup
            fields={state.fields}
            grants={state.grants}
            disabled={Boolean(state.busy || state.theme.loading)}
            brandError={Boolean(state.theme.error)}
            configuredLogoAvailable={Boolean(state.theme.theme.logoUrl)}
            hasLogoUpload={Boolean(state.file)}
            onChange={actions.onFieldsChange}
            onPrepare={actions.onPrepare}
            onFile={actions.onFile}
          />
        )}
      </section>
    );

  return (
    <section aria-label="Reports" className="grant-report-workspace">
      <ReportWorkspaceHeader
        title="Reports"
        description="Every saved report, newest first: grant reports prepared here from an awarded grant, board packages prepared from Board Reports. Open one to edit the words, keep the figures linked to their records, and export."
        actionLabel="Prepare grant report"
        actionDisabled={Boolean(state.busy)}
        actionTone="primary"
        onAction={actions.onStart}
      />
      {state.error && (
        <p role="alert" className="grant-report-workspace__error">
          {state.error}
        </p>
      )}
      {state.listState === 'loading' && (
        <p role="status" className="grant-report-workspace__status">
          Loading saved reports.
        </p>
      )}
      {state.listState === 'error' && (
        <div role="alert" className="grant-report-workspace__error">
          <p>Saved reports could not be loaded. {state.listError}</p>
          <Button tone="clear" size="sm" onClick={actions.onLoadReports}>
            Retry loading reports
          </Button>
        </div>
      )}
      {state.listState === 'ready' && state.reports.length === 0 && (
        <p role="status" className="grant-report-workspace__status">
          No saved reports yet. Prepare a grant report here when an award&apos;s records are ready,
          or a board package from Board Reports.
        </p>
      )}
      {state.listState === 'ready' && state.reports.length > 0 && (
        <ul aria-label="Saved reports" className="grant-report-workspace__report-list">
          {state.reports.map((report) => (
            <li key={report.artifactId}>
              <Button
                tone="clear"
                size="sm"
                disabled={Boolean(state.busy)}
                onClick={() => actions.onReopen(report.artifactId)}
              >
                {report.title}, version {report.version}
              </Button>
              {report.updatedAt && (
                <span className="grant-report-workspace__updated">
                  {' '}
                  Last updated {report.updatedAt}.
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
