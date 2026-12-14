import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from '@tiptap/core';
import { reportFixture } from '../reporting/reportFixture.testData';
import { ReportEditor, type ReportEditorProps } from '@features/artifacts';
import { createReportExtensions } from './extensions';
import { editorLoadingIssue, normalizeEditorBody } from './model';

function props(overrides: Partial<ReportEditorProps> = {}): ReportEditorProps {
  return {
    revision: reportFixture(),
    onSave: vi.fn(async (input) => input.revision),
    onExport: vi.fn(async () => undefined),
    onPreview: vi.fn(async () => ({ blob: new Blob([], { type: 'application/pdf' }) })),
    ...overrides,
  };
}
afterEach(cleanup);

describe('report body safety', () => {
  it('preserves metric references and document metadata through real TipTap parsing', () => {
    const doc = reportFixture().doc;
    const editor = new Editor({ extensions: createReportExtensions(() => doc), content: doc });
    expect(normalizeEditorBody(editor.getJSON().content ?? [])).toEqual(doc.content);
    act(() => editor.commands.clearContent());
    expect(editor.getJSON().content?.some((node) => node.type === 'reportMetric')).toBe(true);
    editor.destroy();
  });
  it.each(['image', 'codeBlock', 'blockquote'])(
    'refuses unsupported %s instead of dropping it',
    (type) => {
      const revision = reportFixture();
      revision.doc.content.push({ type });
      expect(editorLoadingIssue(revision)).toMatch(/unsupported/i);
      render(<ReportEditor {...props({ revision })} />);
      expect(screen.getByRole('alert')).toHaveTextContent(/unsupported/i);
      expect(screen.queryByRole('textbox', { name: 'Report narrative' })).not.toBeInTheDocument();
    },
  );
  it('shows a true empty narrative as editable without inventing facts', async () => {
    const revision = reportFixture();
    revision.doc.content = [];
    render(<ReportEditor {...props({ revision })} />);
    await screen.findByText('Add your narrative. Recorded figures remain linked to their sources.');
    expect(screen.getByRole('textbox', { name: 'Report narrative' })).toBeInTheDocument();
  });
  it('rejects merged table cells before parsing', () => {
    const revision = reportFixture();
    const cell = { type: 'tableCell', attrs: { colspan: 2 }, content: [{ type: 'paragraph' }] };
    revision.doc.content.push({ type: 'table', content: [{ type: 'tableRow', content: [cell] }] });
    expect(editorLoadingIssue(revision)).toMatch(/table/i);
  });
  it('retains the draft when an unsupported table is pasted', () => {
    render(<ReportEditor {...props()} />);
    const narrative = screen.getByRole('textbox', { name: 'Report narrative' });
    const previous = narrative.textContent;
    fireEvent.paste(narrative, {
      clipboardData: {
        getData: (type: string) =>
          type === 'text/html' ? '<table><tr><th>Header</th><td>Mixed cell</td></tr></table>' : '',
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/unsupported/i);
    expect(narrative.textContent).toBe(previous);
  });
  it('accepts adjacent plain text without discarding it', () => {
    const revision = reportFixture();
    revision.doc.content = [
      {
        type: 'paragraph',
        content: ['One ', 'statement'].map((text) => ({ type: 'text', text })),
      },
    ];
    expect(editorLoadingIssue(revision)).toBeNull();
  });
  it('reports an invalid currency before the editor tries to render it', () => {
    const revision = reportFixture();
    revision.doc.attrs.reporting.metrics[0].currency = 'DOLLARS';
    expect(editorLoadingIssue(revision)).toMatch(/currency/i);
  });
});
