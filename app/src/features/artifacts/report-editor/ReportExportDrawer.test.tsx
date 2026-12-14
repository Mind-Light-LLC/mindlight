import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { letterheadFrom } from '@lib/export/reportStandards';
import { reportFixture } from '../reporting/reportFixture.testData';
import type { ReportSnapshot } from '../reporting/types';
import { ReportEditor } from '@features/artifacts';
import type { ReportEditorProps } from '@features/artifacts';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function withSections() {
  const revision = reportFixture();
  revision.doc.content = [
    { type: 'paragraph', content: [{ type: 'text', text: 'Opening.' }] },
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Outcomes' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Meals delivered on time.' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Budget' }] },
    ...clone(revision.doc.content),
  ];
  return revision;
}

function mount(overrides: Partial<ReportEditorProps> = {}) {
  const p: ReportEditorProps = {
    revision: withSections(),
    onSave: vi.fn(async (input) => ({ ...clone(input.revision), doc: clone(input.doc) })),
    onExport: vi.fn(async () => undefined),
    onPreview: vi.fn(async () => ({ blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) })),
    ...overrides,
  };
  render(<ReportEditor {...p} />);
  fireEvent.click(screen.getByRole('button', { name: 'Export' }));
  return p;
}
const drawer = () => screen.getByRole('dialog');
afterEach(cleanup);

describe('the export drawer', () => {
  it('opens on the saved version with PDF chosen, every section in, and the standards on the page', () => {
    const letterhead = letterheadFrom({
      name: 'Riverbend Community Kitchen',
      ein: '00-0000000',
      mailing_address: '412 River Road',
      city: 'Riverbend',
      state: 'CO',
      postal_code: '80401',
      report_standards: { pageSize: 'a4' },
    });
    mount({ letterhead });
    const dialog = drawer();
    expect(within(dialog).getByText('Export version 1')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'PDF' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const sections = within(dialog).getByRole('region', { name: 'Sections' });
    const boxes = within(sections).getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    boxes.forEach((box) => expect(box).toBeChecked());
    const marks = within(dialog).getByRole('region', { name: 'Marks' });
    expect(marks).toHaveTextContent('DRAFT on every page until this version is reviewed.');
    expect(marks).toHaveTextContent('A4 pages, numbered, with Riverbend Community Kitchen.');
    expect(marks).toHaveTextContent('412 River Road, Riverbend, CO 80401, EIN 00-0000000');
    expect(marks).toHaveTextContent('Unaudited management report.');
    expect(marks).toHaveTextContent('Typeface Liberation Sans.');
    const check = within(dialog).getByRole('region', { name: 'Source check' });
    expect(check).toHaveTextContent(/Figures as saved/);
    expect(within(check).queryByRole('button', { name: 'Check sources now' })).toBeNull();
  });

  it('points to Settings when the organization has no report standards yet', () => {
    mount();
    expect(within(drawer()).getByRole('region', { name: 'Marks' })).toHaveTextContent(
      'Letter pages. Set Report standards in Settings for letterhead and footer.',
    );
  });

  it('exports a copy without the sections left out and leaves the saved version whole', async () => {
    const p = mount();
    const dialog = drawer();
    const sections = within(dialog).getByRole('region', { name: 'Sections' });
    fireEvent.click(within(sections).getAllByRole('checkbox')[1]);
    expect(sections).toHaveTextContent('1 section left out');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excel' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download Excel' }));
    await waitFor(() => expect(p.onExport).toHaveBeenCalledOnce());
    const [revision, format] = vi.mocked(p.onExport).mock.calls[0];
    expect(format).toBe('xlsx');
    const text = JSON.stringify(revision.doc.content);
    expect(text).toContain('Outcomes');
    expect(text).not.toContain('Budget"');
    expect(text).not.toContain('reportMetric');
    expect(text).toContain('Sections left out of this export: Budget.');
    expect(revision.version).toBe(1);
    expect(p.revision.doc.content.map((n) => n.type)).toContain('reportMetric');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('names the figures a source refresh would change, read from the proposal', async () => {
    const refreshed: ReportSnapshot = clone(withSections().doc);
    refreshed.attrs.reporting.metrics[0].value = 1250.5;
    const p = mount({ onRefresh: vi.fn(async () => refreshed) });
    const dialog = drawer();
    const check = within(dialog).getByRole('region', { name: 'Source check' });
    fireEvent.click(within(check).getByRole('button', { name: 'Check sources now' }));
    await waitFor(() => expect(p.onRefresh).toHaveBeenCalledOnce());
    await waitFor(() => expect(check).toHaveTextContent('1 of 1 figure has changed at the source'));
    expect(check).toHaveTextContent('Spending in period: $0.00 to $1,250.50');
    expect(within(dialog).getByRole('button', { name: 'Download PDF' })).toBeEnabled();
  });

  it('says a reviewed version carries no draft mark', () => {
    const revision = withSections();
    revision.doc.attrs.reporting.review = {
      status: 'reviewed',
      reviewerId: 'staff-reviewer',
      reviewedAt: revision.savedAt,
      reviewedRevision: revision.version,
      reviewedArtifactId: revision.artifactId,
      reviewedCheckpointId: revision.checkpointId,
    };
    mount({ revision });
    expect(within(drawer()).getByRole('region', { name: 'Marks' })).toHaveTextContent(
      'Reviewed version 1: no draft mark.',
    );
  });
});
