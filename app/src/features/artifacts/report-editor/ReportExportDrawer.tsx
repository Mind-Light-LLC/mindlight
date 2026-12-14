import { useEffect, useState } from 'react';
import { GlassButton as Button } from '@components/ui/glass';
import Checkbox from '@components/ui/Checkbox';
import { Modal } from '@components/ui/Modal';
import { FORMAT_LABEL, exportMarks, figureChanges } from './exportMarks';
import { outlineOf } from './outline';
import type { ReportExportFormat } from './types';
import type { ReportEditorSession } from './useReportEditorSession';

/**
 * The export drawer (T403): the one place a saved version is turned into a
 * file. It asks two things a person decides at the door, the format and which
 * sections leave, and states the rest: the marks the Report standards put on
 * the page, and whether the figures still match their sources. It never
 * edits the saved version; leaving a section out trims a copy on the way out
 * and says so on the last line of the file.
 */
const FORMATS: ReportExportFormat[] = ['pdf', 'docx', 'xlsx'];

function formatStamp(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso || 'never';
  return new Date(time).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ReportExportDrawer({
  session,
  open,
  onClose,
}: {
  session: ReportEditorSession;
  open: boolean;
  onClose: () => void;
}) {
  const { state, canExport, canRefresh, exportReport, letterhead } = session;
  const [format, setFormat] = useState<ReportExportFormat>('pdf');
  const [omit, setOmit] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    setOmit(new Set());
  }, [state.saved]);
  const saved = state.saved;
  const sections = outlineOf(saved.doc.content);
  const changes = figureChanges(saved, state.proposal);
  const busy = Boolean(state.busy);
  const toggle = (index: number, included: boolean) =>
    setOmit((current) => {
      const next = new Set(current);
      if (included) next.delete(index);
      else next.add(index);
      return next;
    });
  return (
    <Modal isOpen={open} onClose={onClose} size="md" aria-label="Export">
      <Modal.Header
        title={`Export version ${saved.version}`}
        subtitle={`${saved.doc.attrs.reporting.title || 'Untitled report'}, saved ${formatStamp(saved.savedAt)}`}
        onClose={onClose}
      />
      <Modal.Body>
        <div className="report-drawer">
          <section aria-label="File format">
            <h3 className="report-panel__title">File</h3>
            <div className="report-controls" role="group" aria-label="File format">
              {FORMATS.map((candidate) => (
                <Button
                  key={candidate}
                  tone="clear"
                  size="sm"
                  aria-pressed={format === candidate}
                  onClick={() => setFormat(candidate)}
                >
                  {FORMAT_LABEL[candidate]}
                </Button>
              ))}
            </div>
          </section>
          <section aria-label="Sections">
            <h3 className="report-panel__title">Sections</h3>
            {sections.length ? (
              <ul className="report-drawer__sections">
                {sections.map((entry) => (
                  <li key={entry.index} className={`report-outline__item--${entry.level}`}>
                    <label>
                      <Checkbox
                        checked={!omit.has(entry.index)}
                        onChange={(event) => toggle(entry.index, event.target.checked)}
                      />
                      <span>{entry.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="report-note">No section headings; the whole document leaves.</p>
            )}
            {omit.size > 0 && (
              <p className="report-note">
                {omit.size} {omit.size === 1 ? 'section' : 'sections'} left out; the file says so on
                its last line. The saved version keeps them.
              </p>
            )}
          </section>
          <section aria-label="Marks">
            <h3 className="report-panel__title">On the page</h3>
            <ul className="report-facts">
              {exportMarks(saved, letterhead, format).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          <section aria-label="Source check">
            <h3 className="report-panel__title">Source check</h3>
            {changes.length ? (
              <>
                <p className="report-note report-fact--warn">
                  {changes.length} of {saved.doc.attrs.reporting.metrics.length}{' '}
                  {changes.length === 1 ? 'figure has' : 'figures have'} changed at the source since
                  this version was saved. Accept the refresh and save, or export as saved.
                </p>
                <ul className="report-facts">
                  {changes.map((change) => (
                    <li key={change.label}>
                      {change.label}: {change.before} to {change.after}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="report-note">
                {state.proposal
                  ? 'The latest source read matches the figures in this version.'
                  : `Figures as saved ${formatStamp(saved.savedAt)}.`}
              </p>
            )}
            {canRefresh && !state.proposal && (
              <div className="report-controls">
                <Button
                  tone="clear"
                  size="sm"
                  disabled={busy || state.dirty}
                  onClick={() => void state.refresh()}
                >
                  Check sources now
                </Button>
              </div>
            )}
          </section>
        </div>
      </Modal.Body>
      <Modal.Footer align="end">
        <Button tone="clear" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={!canExport}
          onClick={() => {
            void exportReport(format, { omitSections: omit });
            onClose();
          }}
        >
          Download {FORMAT_LABEL[format]}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
