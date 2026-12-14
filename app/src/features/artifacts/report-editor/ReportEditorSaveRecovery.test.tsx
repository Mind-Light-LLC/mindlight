import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ReportEditor,
  type ReportEditorProps,
  type ReportSaveRequest,
  type SavedReportRevision,
} from '@features/artifacts';
import { reportFixture } from '../reporting/reportFixture.testData';
import { useReportDraft } from './useReportDraft';

function acknowledgement(input: ReportSaveRequest): SavedReportRevision {
  return {
    ...structuredClone(input.revision),
    doc: structuredClone(input.doc),
    checkpointId: input.requestId,
    version: input.revision.version + 1,
    actorId: 'staff-reviewer',
    savedAt: '2026-09-13T04:00:00Z',
  };
}

function mount(overrides: Partial<ReportEditorProps>) {
  const props: ReportEditorProps = {
    revision: reportFixture(),
    onSave: vi.fn(async (input: ReportSaveRequest) => acknowledgement(input)),
    onExport: vi.fn(async () => undefined),
    onPreview: vi.fn(async () => ({ blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }) })),
    ...overrides,
  };
  render(<ReportEditor {...props} />);
  return props;
}

function editTitle(value: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Report title' }), { target: { value } });
}

afterEach(cleanup);

describe('report workspace save recovery', () => {
  it('blocks applying a conflicted source refresh until the latest version is explicitly adopted', async () => {
    const proposed = reportFixture().doc;
    proposed.attrs.reporting.metrics[0].value = 42;
    const latest = reportFixture();
    latest.version = 2;
    latest.checkpointId = 'remote-refresh-2';
    const onSave = vi
      .fn<ReportEditorProps['onSave']>()
      .mockRejectedValueOnce(
        Object.assign(new Error('A newer version exists.'), { code: 'conflict' }),
      )
      .mockImplementation(async (input) => acknowledgement(input));
    mount({ onSave, onRefresh: async () => proposed, onReload: async () => latest });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh source data' }));
    await screen.findByRole('region', { name: 'Source refresh proposal' });
    fireEvent.click(screen.getByRole('button', { name: 'Apply source refresh' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Apply source refresh' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply source refresh' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('region', { name: 'Source refresh proposal' })).toBeVisible();
    expect(screen.getByText('Spending in period: $0.00')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    await screen.findByRole('region', { name: 'Latest saved version' });
    fireEvent.click(screen.getByRole('button', { name: 'Replace with latest version' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh source data' }));
    await screen.findByRole('region', { name: 'Source refresh proposal' });
    fireEvent.click(screen.getByRole('button', { name: 'Apply source refresh' }));
    await screen.findByText('Saved version 3');
    expect(onSave.mock.calls[1][0].revision.version).toBe(2);
    expect(onSave.mock.calls[1][0].action).toBe('refresh');
  });

  it('refuses every save entry point while the current revision is conflicted', async () => {
    const revision = reportFixture();
    const onSave = vi
      .fn<ReportEditorProps['onSave']>()
      .mockRejectedValue(Object.assign(new Error('A newer version exists.'), { code: 'conflict' }));
    const { result } = renderHook(() =>
      useReportDraft({
        revision,
        onSave,
        onExport: async () => undefined,
        onPreview: async () => ({ blob: new Blob(['pdf'], { type: 'application/pdf' }) }),
      }),
    );
    await act(async () => result.current.save('refresh', revision.doc));
    expect(result.current.conflict).toBe(true);
    for (const action of ['save', 'refresh', 'review'] as const) {
      await act(async () => result.current.save(action, revision.doc));
    }
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(result.current.saved.version).toBe(1);
  });

  it('retains a conflicted draft until the user explicitly replaces it with the latest version', async () => {
    const latest = reportFixture();
    latest.version = 2;
    latest.checkpointId = 'remote-checkpoint-2';
    latest.doc.attrs.reporting.title = 'A colleague updated this report';
    const onSave = vi
      .fn<ReportEditorProps['onSave']>()
      .mockRejectedValueOnce(
        Object.assign(new Error('A newer report version exists.'), { code: 'conflict' }),
      )
      .mockImplementation(async (input) => acknowledgement(input));
    const onReload = vi.fn(async () => structuredClone(latest));
    const onRevisionChange = vi.fn();
    const props = mount({ onSave, onReload, onRevisionChange });

    editTitle('My unsaved report changes');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A newer report version exists.');
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue(
      'My unsaved report changes',
    );
    expect(screen.getByRole('button', { name: 'Retry save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onRevisionChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    await screen.findByRole('region', { name: 'Latest saved version' });
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue(
      'My unsaved report changes',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Keep my draft' }));
    expect(screen.queryByRole('region', { name: 'Latest saved version' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry save' })).toBeDisabled();
    expect(onRevisionChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    await screen.findByRole('region', { name: 'Latest saved version' });
    fireEvent.click(screen.getByRole('button', { name: 'Replace with latest version' }));
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue(
      latest.doc.attrs.reporting.title,
    );
    expect(onRevisionChange).toHaveBeenCalledTimes(1);
    expect(onRevisionChange).toHaveBeenLastCalledWith(latest);
    expect(onSave).toHaveBeenCalledTimes(1);

    editTitle('My changes based on the latest report');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onRevisionChange).toHaveBeenCalledTimes(2));
    const [first] = onSave.mock.calls[0];
    const [second] = onSave.mock.calls[1];
    expect(second.revision.version).toBe(2);
    expect(second.requestId).not.toBe(first.requestId);
    expect(second.doc.attrs.reporting.sources).toEqual(props.revision.doc.attrs.reporting.sources);
    expect(second.doc.attrs.reporting.metrics).toEqual(props.revision.doc.attrs.reporting.metrics);
    expect(screen.getByText('Saved version 3')).toBeInTheDocument();
  });

  it('retries an ambiguous workspace acknowledgement with the same draft and request identity', async () => {
    const onSave = vi
      .fn<ReportEditorProps['onSave']>()
      .mockRejectedValueOnce(
        Object.assign(new Error('The save acknowledgement was interrupted.'), { code: 'retry' }),
      )
      .mockImplementation(async (input) => acknowledgement(input));
    mount({ onSave });
    editTitle('A retained draft');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Retry save' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    await screen.findByText('Saved version 2');
    expect(onSave.mock.calls[1][0]).toEqual(onSave.mock.calls[0][0]);
    expect(screen.getByRole('textbox', { name: 'Report title' })).toHaveValue('A retained draft');
  });
});
