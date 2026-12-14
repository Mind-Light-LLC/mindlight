import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import { outlineOf, type OutlineEntry } from './outline';
import type { ReportSnapshot } from '../reporting/types';

/**
 * The left rail of the Studio: the document's sections, and the template the
 * document was prepared from. Clicking a section moves the editor to that
 * heading. Sections are read from the draft, so a heading typed a moment ago
 * is already here; switching a section off for export is the next cell's
 * work and is not offered until it exists.
 */
function headingPosition(editor: Editor, ordinal: number): number | null {
  let seen = -1;
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name !== 'heading') return true;
    seen += 1;
    if (seen === ordinal) found = pos + 1;
    return found === null;
  });
  return found;
}

export function ReportSectionsRail({
  draft,
  editor,
}: {
  draft: ReportSnapshot;
  editor: Editor | null;
}) {
  const meta = draft.attrs.reporting;
  const outline = outlineOf(draft.content);
  const [active, setActive] = useState<number | null>(null);
  const go = (entry: OutlineEntry) => {
    setActive(entry.index);
    if (!editor) return;
    const pos = headingPosition(editor, entry.index);
    if (pos === null) return;
    editor.chain().focus(pos).scrollIntoView().run();
  };
  return (
    <aside className="report-rail" aria-label="Report sections and template">
      <section className="report-panel">
        <h3 className="report-panel__title">Sections</h3>
        {outline.length ? (
          <ol className="report-outline">
            {outline.map((entry) => (
              <li
                key={entry.index}
                className={`report-outline__item report-outline__item--${entry.level}`}
              >
                <button
                  type="button"
                  className="report-outline__link"
                  aria-current={active === entry.index ? 'true' : undefined}
                  onClick={() => go(entry)}
                >
                  {entry.text}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="report-note">No headings yet. Add one with the formatting tools.</p>
        )}
      </section>
      <section className="report-panel">
        <h3 className="report-panel__title">Template</h3>
        <dl className="report-meta">
          <div>
            <dt>Issuer</dt>
            <dd>
              {meta.template.issuer}, version {meta.template.version}
            </dd>
          </div>
          <div>
            <dt>Framework</dt>
            <dd>{meta.template.framework}</dd>
          </div>
          <div>
            <dt>Period</dt>
            <dd>
              {meta.scope.periodStart} to {meta.scope.periodEnd}
            </dd>
          </div>
          <div>
            <dt>Recipient</dt>
            <dd>{meta.scope.recipient}</dd>
          </div>
          <div>
            <dt>Preparer</dt>
            <dd>{meta.scope.preparer}</dd>
          </div>
          <div>
            <dt>Reviewer</dt>
            <dd>{meta.scope.reviewer}</dd>
          </div>
        </dl>
        <p className="report-note">{meta.template.customization}</p>
      </section>
    </aside>
  );
}
