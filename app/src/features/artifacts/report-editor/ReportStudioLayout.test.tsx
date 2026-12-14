import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportFixture } from '../reporting/reportFixture.testData';
import { ReportEditor } from '@features/artifacts';
import type { ReportEditorProps } from '@features/artifacts';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function withHeadings() {
  const revision = reportFixture();
  revision.doc.content = [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Outcomes' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Meals delivered on time.' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Budget' }] },
    ...clone(revision.doc.content),
  ];
  return revision;
}

function mount(overrides: Partial<ReportEditorProps> = {}) {
  const p: ReportEditorProps = {
    revision: withHeadings(),
    onSave: vi.fn(async (input) => ({ ...clone(input.revision), doc: clone(input.doc) })),
    onExport: vi.fn(async () => undefined),
    onPreview: vi.fn(async () => ({ blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) })),
    ...overrides,
  };
  render(<ReportEditor {...p} />);
  return p;
}
afterEach(cleanup);

describe('Report Studio layout', () => {
  it('lists the document sections from its headings and moves the editor on click', () => {
    mount();
    const rail = screen.getByRole('complementary', { name: 'Report sections and template' });
    const links = within(rail).getAllByRole('button');
    expect(links.map((el) => el.textContent)).toEqual(['Outcomes', 'Budget']);
    fireEvent.click(links[1]);
    expect(links[1]).toHaveAttribute('aria-current', 'true');
    expect(links[0]).not.toHaveAttribute('aria-current');
  });

  it('reads the template and the scope beside the sections', () => {
    mount();
    const rail = screen.getByRole('complementary', { name: 'Report sections and template' });
    const meta = reportFixture().doc.attrs.reporting;
    expect(within(rail).getByText(meta.scope.recipient)).toBeInTheDocument();
    expect(within(rail).getByText(meta.template.framework)).toBeInTheDocument();
    expect(
      within(rail).getByText(`${meta.scope.periodStart} to ${meta.scope.periodEnd}`),
    ).toBeInTheDocument();
  });

  it('summarises sources, offers export from the saved version and shows the trail', () => {
    mount();
    const sources = screen.getByRole('region', { name: 'Sources' });
    expect(within(sources).getByText(/source record/)).toBeInTheDocument();
    expect(within(sources).getByText(/recorded figure/)).toBeInTheDocument();
    const exportPanel = screen.getByRole('region', { name: 'Export' });
    for (const name of ['Preview PDF', 'Export'])
      expect(within(exportPanel).getByRole('button', { name })).not.toBeDisabled();
    const trail = screen.getByRole('region', { name: 'Trail' });
    expect(within(trail).getByText(/Version 1 saved/)).toBeInTheDocument();
  });

  it('keeps the status strip at the top with the state the tests already pin', () => {
    mount();
    const strip = screen.getByRole('status');
    expect(within(strip).getByText('Saved version 1')).toBeInTheDocument();
    expect(within(strip).getByText('Review needed')).toBeInTheDocument();
    expect(within(strip).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(within(strip).getByRole('button', { name: 'Mark reviewed' })).not.toBeDisabled();
  });

  it('says so when the document has no headings yet', () => {
    mount({ revision: reportFixture() });
    expect(
      screen.getByText('No headings yet. Add one with the formatting tools.'),
    ).toBeInTheDocument();
  });
});
