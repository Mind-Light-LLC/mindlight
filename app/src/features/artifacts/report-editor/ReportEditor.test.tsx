import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportFixture } from '../reporting/reportFixture.testData';
import type { SavedReportRevision } from '../reporting/types';
import { ReportEditor, ReportEditorSaveError } from '@features/artifacts';
import type { ReportEditorProps, ReportSaveRequest } from '@features/artifacts';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
function acknowledgement(input: ReportSaveRequest): SavedReportRevision {
  const next = {
    ...clone(input.revision),
    doc: clone(input.doc),
    checkpointId: input.requestId,
    version: input.revision.version + 1,
    actorId: 'staff-reviewer',
    savedAt: '2026-09-10T04:00:00Z',
  };
  if (input.action === 'review')
    next.doc.attrs.reporting.review = {
      status: 'reviewed',
      reviewerId: next.actorId,
      reviewedAt: next.savedAt,
      reviewedRevision: next.version,
      reviewedArtifactId: next.artifactId,
      reviewedCheckpointId: next.checkpointId,
    };
  return next;
}
function props(overrides: Partial<ReportEditorProps> = {}): ReportEditorProps {
  return {
    revision: reportFixture(),
    onSave: vi.fn(async (input) => acknowledgement(input)),
    onExport: vi.fn(async () => undefined),
    onPreview: vi.fn(async () => ({ blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) })),
    ...overrides,
  };
}
function mount(overrides: Partial<ReportEditorProps> = {}) {
  const p = props(overrides);
  render(<ReportEditor {...p} />);
  return p;
}
function editTitle(value = 'Quarterly progress') {
  fireEvent.change(screen.getByRole('textbox', { name: 'Report title' }), { target: { value } });
}
afterEach(cleanup);

describe('ReportEditor save and review', () => {
  it('edits a real report, preserves its evidence and reopens the acknowledged version', async () => {
    const onRevisionChange = vi.fn();
    const p = props({ onRevisionChange });
    p.revision.doc.attrs.language = 'es';
    const view = render(<ReportEditor {...p} />);
    expect(screen.getByRole('textbox', { name: 'Report narrative' })).toHaveAttribute(
      'contenteditable',
      'true',
    );
    expect(screen.getByText('Spending in period: $0.00')).toHaveAttribute(
      'contenteditable',
      'false',
    );
    expect(screen.getByText('Saved version 1')).toBeInTheDocument();
    editTitle();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onRevisionChange).toHaveBeenCalledOnce());
    const call = vi.mocked(p.onSave).mock.calls[0][0];
    expect(call.doc.attrs.language).toBe('es');
    expect(call.doc.attrs.reporting.title).toBe('Quarterly progress');
    expect(call.doc.attrs.reporting.metrics).toEqual(p.revision.doc.attrs.reporting.metrics);
    expect(call.doc.attrs.reporting.sources).toEqual(p.revision.doc.attrs.reporting.sources);
    expect(p.revision.doc.attrs.reporting.title).toBe('Grant report');
    view.unmount();
    render(<ReportEditor {...p} revision={onRevisionChange.mock.calls[0][0]} />);
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Quarterly progress');
    expect(screen.getByText('Saved version 2')).toBeInTheDocument();
  });

  it('retains edits and repeats an ambiguous save with the same UUID and payload', async () => {
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(
        new ReportEditorSaveError('retry', 'Connection interrupted. Retry this save.'),
      )
      .mockImplementation(acknowledgement);
    mount({ onSave });
    editTitle();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Connection interrupted. Retry this save.');
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Quarterly progress');
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    await screen.findByText('Saved version 2');
    expect(onSave.mock.calls[1][0]).toEqual(onSave.mock.calls[0][0]);
  });

  it('gives changed content a new request identity after failure', async () => {
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(new ReportEditorSaveError('retry', 'Try again'))
      .mockImplementation(acknowledgement);
    mount({ onSave });
    editTitle('First attempt');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Try again');
    editTitle('New attempt');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved version 2');
    expect(onSave.mock.calls[1][0].requestId).not.toBe(onSave.mock.calls[0][0].requestId);
    expect(onSave.mock.calls[0][0].doc.attrs.reporting.title).toBe('First attempt');
  });

  it('never calls an unmatched response Saved', async () => {
    const onSave = vi.fn(async (input: ReportSaveRequest) => ({
      ...acknowledgement(input),
      checkpointId: 'wrong-request',
    }));
    mount({ onSave });
    editTitle();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('alert');
    expect(screen.queryByText('Saved version 2')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Quarterly progress');
  });

  it('requires a deliberate reload choice after a conflict and retains the draft', async () => {
    const latest = reportFixture();
    latest.version = 2;
    latest.checkpointId = 'latest';
    const onReload = vi.fn(async () => latest);
    const onSave = vi.fn(async () => {
      throw new ReportEditorSaveError('conflict', 'Another staff member saved a newer version.');
    });
    render(<ReportEditor {...props({ onSave, onReload })} />);
    editTitle('My retained draft');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Another staff member saved a newer version.');
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    await screen.findByRole('button', { name: 'Replace with latest version' });
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('My retained draft');
    fireEvent.click(screen.getByRole('button', { name: 'Keep my draft' }));
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('My retained draft');
    onReload.mockRejectedValueOnce(new Error('Latest version is unavailable.'));
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    await screen.findByText('Latest version is unavailable.');
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('My retained draft');
  });

  it('reviews explicitly and invalidates that review when the title changes', async () => {
    const p = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await screen.findByText('Reviewed version 2');
    expect(vi.mocked(p.onSave).mock.calls[0][0].action).toBe('review');
    editTitle();
    expect(screen.getByText('Review needed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved version 3');
    expect(vi.mocked(p.onSave).mock.calls[1][0].doc.attrs.reporting.review.status).toBe('draft');
  });

  it('retains the navigation guard while a review save remains unconfirmed', async () => {
    const onDirtyChange = vi.fn();
    const onSave = vi
      .fn()
      .mockRejectedValue(new ReportEditorSaveError('retry', 'Review save interrupted.'));
    render(<ReportEditor {...props({ onDirtyChange, onSave })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await screen.findByText('Review save interrupted.');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it('keeps a source refresh as a proposal until Apply', async () => {
    const candidate = clone(reportFixture().doc);
    candidate.attrs.reporting.metrics[0].value = 25;
    const p = props({ onRefresh: vi.fn(async () => candidate) });
    render(<ReportEditor {...p} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh source data' }));
    await screen.findByRole('button', { name: 'Apply source refresh' });
    expect(p.onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply source refresh' }));
    await screen.findByText('Saved version 2');
    expect(vi.mocked(p.onSave).mock.calls[0][0].action).toBe('refresh');
  });
  it('labels a recorded outcome target explicitly in the editor', () => {
    const revision = reportFixture();
    Object.assign(revision.doc.attrs.reporting.metrics[0], {
      label: 'Participants',
      unit: 'people',
      currency: null,
      value: 12,
      role: 'target',
    });
    mount({ revision });
    expect(screen.getByText('Participants (target): 12 people')).toHaveAttribute(
      'contenteditable',
      'false',
    );
    expect(screen.queryByText('Participants: 12 people')).not.toBeInTheDocument();
  });
  it.each(['complete', 'partial'] as const)('shows every captured gap for a %s metric', (state) => {
    const revision = reportFixture();
    const metric = revision.doc.attrs.reporting.metrics[0];
    metric.state = state;
    metric.provenance.gaps = [
      {
        severity: 'material',
        statement: 'Unassigned costs are excluded.',
        remedy: 'Attribute those costs.',
      },
      { severity: 'context', statement: 'Only posted transactions are included.' },
    ];
    mount({ revision });
    expect(
      screen.getByText(/material.*Unassigned costs are excluded.*Attribute those costs/),
    ).toBeVisible();
    expect(screen.getByText(/context.*Only posted transactions are included/)).toBeVisible();
  });
});

describe('export and switching guards', () => {
  it('saves a prepared draft before it can be reviewed or downloaded', async () => {
    const revision = reportFixture();
    revision.version = 0;
    revision.checkpointId = 'unsaved';
    revision.savedAt = '';
    mount({ revision });

    expect(screen.getByText('Prepared draft')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Preview PDF' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await screen.findByText('Saved version 1');
    expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
  });

  it('does not accept an arbitrary version-zero revision as a prepared draft', () => {
    const revision = reportFixture();
    revision.version = 0;
    revision.checkpointId = 'wrong-checkpoint';
    revision.savedAt = '';
    mount({ revision });

    expect(screen.getByRole('alert')).toHaveTextContent('version: Too small');
    expect(screen.queryByText('Prepared draft')).not.toBeInTheDocument();
  });

  it('exports the same saved snapshot in each format and disables downloads after editing', async () => {
    const p = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(p.onExport).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Word' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Word' }));
    await waitFor(() => expect(p.onExport).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    await waitFor(() => expect(p.onExport).toHaveBeenCalledTimes(3));
    const calls = vi.mocked(p.onExport).mock.calls;
    expect(calls[0][0]).toEqual(calls[1][0]);
    expect(calls[1][0]).toEqual(calls[2][0]);
    expect(calls[0][0]).toEqual(p.revision);
    expect(calls.map((call) => call[1])).toEqual(['pdf', 'docx', 'xlsx']);
    editTitle();
    for (const name of ['Export', 'Preview PDF']) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(p.onExport).toHaveBeenCalledTimes(3);
    expect(p.onPreview).not.toHaveBeenCalled();
  });
  it('shows export failure without removing the report', async () => {
    mount({
      onExport: vi.fn().mockRejectedValue(new Error('This character needs a supported font.')),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await screen.findByText('This character needs a supported font.');
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Grant report');
  });
  it('guards a new organization while preserving local edits', async () => {
    const p = props();
    const view = render(<ReportEditor {...p} />);
    editTitle('Unsaved original');
    const next = clone(p.revision);
    next.nonprofitId = 'org-2';
    next.artifactId = 'report-2';
    next.doc.attrs.reporting.reportId = next.artifactId;
    const meta = next.doc.attrs.reporting;
    [meta.scope, ...meta.sources, ...meta.metrics].forEach((item) => {
      item.nonprofitId = next.nonprofitId;
    });
    view.rerender(<ReportEditor {...p} revision={next} />);
    await screen.findByText('Unsaved changes belong to the previous report.');
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Unsaved original');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes and open report' }));
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('Grant report'),
    );
  });
});
