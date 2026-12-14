import { useState } from 'react';
import { EditorContent } from '@tiptap/react';
import { GlassButton as Button } from '@components/ui/glass';
import Input from '@components/ui/Input';
import { Modal } from '@components/ui/Modal';
import { copy } from './model';
import type { ReportEditorProps } from './types';
import { useReportEditorSession } from './useReportEditorSession';
import { ReportEditorTools } from './ReportEditorTools';
import { ReportEditorDetails } from './ReportEditorDetails';
import { ReportStatusStrip } from './ReportStatusStrip';
import { ReportSectionsRail } from './ReportSectionsRail';
import { ReportExportPanel, ReportSourcesPanel, ReportTrailPanel } from './ReportSidePanels';
import { ReportExportDrawer } from './ReportExportDrawer';
import './reportEditor.css';

/**
 * The report editor, laid out as the Studio (T400, 2026-09-15): the status
 * strip on top, the document's sections on the left, the paper in the
 * middle with the words editable in place and the recorded figures locked,
 * and on the right where the figures came from, how the saved version
 * leaves, and what has happened to it.
 *
 * Nothing about the document contract moved. Save, review, source refresh,
 * conflict handling and export are the same `useReportDraft` state machine
 * the single-column editor ran; the Studio only decides where each of them
 * is read. The strings the editor tests pin are unchanged for that reason.
 */
export function ReportEditor(props: ReportEditorProps) {
  const session = useReportEditorSession(props);
  const { state, editor, disabled, logo, previewUrl, closePreview } = session;
  const [exporting, setExporting] = useState(false);
  const meta = state.draft.attrs.reporting;
  if (state.loadingIssue)
    return (
      <section className="report-editor" aria-label="Report editor">
        <p role="alert">{state.loadingIssue}</p>
        <p>The saved report is preserved. Open a supported revision to continue.</p>
      </section>
    );
  return (
    <section className="report-editor" aria-label="Report editor" aria-busy={Boolean(state.busy)}>
      <ReportStatusStrip
        session={session}
        onReload={Boolean(props.onReload)}
        canRefresh={Boolean(props.onRefresh)}
      />
      {state.error && (
        <p role="alert" className="report-error">
          {state.error.message}
        </p>
      )}
      {state.incoming && (
        <div className="report-error">
          <p>Unsaved changes belong to the previous report.</p>
          <Button
            disabled={Boolean(state.busy)}
            onClick={() => state.incoming && state.accept(state.incoming, false)}
          >
            Discard changes and open report
          </Button>
        </div>
      )}
      <div className="report-studio">
        <ReportSectionsRail draft={state.draft} editor={editor} />
        <div className="report-studio__main">
          <Input
            label="Report title"
            value={meta.title}
            disabled={disabled}
            onChange={(event) => {
              const doc = copy(state.draft);
              doc.attrs.reporting.title = event.target.value;
              state.edit(doc);
            }}
          />
          <ReportEditorTools editor={editor} disabled={disabled} />
          <div className="report-paper" style={{ borderTopColor: meta.brand.theme.accent }}>
            <header>
              {logo && (
                <img
                  src={logo}
                  alt={`${meta.brand.theme.orgName} logo`}
                  width="100"
                  style={{ maxHeight: 64, objectFit: 'contain' }}
                />
              )}
              <p>{meta.brand.theme.orgName}</p>
              <h2>{meta.title || 'Untitled report'}</h2>
              <p>
                {meta.scope.periodStart} to {meta.scope.periodEnd}
              </p>
            </header>
            {state.draft.content.length === 0 && (
              <p>Add your narrative. Recorded figures remain linked to their sources.</p>
            )}
            <EditorContent editor={editor} />
            <p className="report-note">
              Recorded figures are protected. Update them through source refresh.
            </p>
          </div>
          <ReportEditorDetails state={state} />
        </div>
        <aside className="report-rail" aria-label="Sources, export and trail">
          <ReportSourcesPanel draft={state.draft} />
          <ReportExportPanel session={session} onOpenDrawer={() => setExporting(true)} />
          <ReportTrailPanel saved={state.saved} />
        </aside>
      </div>
      <ReportExportDrawer session={session} open={exporting} onClose={() => setExporting(false)} />
      <Modal isOpen={Boolean(previewUrl)} onClose={closePreview} size="lg">
        <Modal.Header
          title={`PDF preview: version ${state.saved.version}`}
          onClose={closePreview}
        />
        <Modal.Body>
          <object
            data={previewUrl}
            type="application/pdf"
            aria-label="Generated report PDF"
            className="report-preview"
          >
            <p>Preview unavailable here. Close this window and download the PDF.</p>
          </object>
        </Modal.Body>
      </Modal>
    </section>
  );
}
