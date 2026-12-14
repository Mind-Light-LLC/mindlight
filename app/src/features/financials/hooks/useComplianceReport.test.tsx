import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { build990Data } from '../utils/form990Utils';
import { useComplianceReport } from './useComplianceReport';

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  generate: vi.fn(),
  update: vi.fn(),
  rewrite: vi.fn(),
}));
vi.mock('@api', () => ({
  financialsApi: {
    getComplianceReport: mocks.load,
    upsertComplianceReport: mocks.save,
    updateComplianceNarrative: mocks.update,
  },
}));
vi.mock('@lib/aiService', () => ({
  generateComplianceAnalysis: mocks.generate,
  rewriteNarrative: mocks.rewrite,
  isComplianceAnalysisUnavailable: (value: { analysisUnavailable?: boolean } | null) =>
    value?.analysisUnavailable === true,
}));
const input = { nonprofit: { id: 'org-a' }, data990: build990Data({}), donations: [] };
const generated = {
  partIIINarrative: 'Draft narrative.',
  complianceScore: 98,
  functionalExpenseAnalysis: { programRatio: 99 },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue({ data: null, error: null });
  mocks.save.mockResolvedValue({ data: { id: 'saved-id' }, error: null });
  mocks.generate.mockResolvedValue(generated);
  mocks.update.mockResolvedValue({ data: { id: 'saved-id' }, error: null });
  mocks.rewrite.mockResolvedValue('Rewritten narrative.');
});

describe('useComplianceReport', () => {
  it('passes only narrative draft data to the UI and PDF caller', async () => {
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.report?._dbId).toBe('saved-id'));
    expect(result.current.narrativeSaved).toBe(true);
    expect(Object.keys(result.current.report ?? {}).sort()).toEqual([
      '_dbId',
      'partIIIDrafts',
      'partIIINarrative',
    ]);
    expect(mocks.save).toHaveBeenCalledWith({
      nonprofit_id: 'org-a',
      fiscal_year: new Date().getFullYear(),
      part_iii_narrative: 'Draft narrative.',
      part_iii_drafts: expect.any(Array),
      raw_data_snapshot: input.data990,
    });
  });

  it('sanitizes legacy persisted verdicts before returning a report', async () => {
    mocks.load.mockResolvedValue({
      data: {
        ...generated,
        id: 'existing-id',
        part_iii_narrative: 'Reviewed draft.',
        part_iii_drafts: [],
        compliance_score: 100,
        audit_risk_level: 'low',
        updated_at: '2026-09-10T00:00:00Z',
      },
      error: null,
    });
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.report).toEqual({
      _dbId: 'existing-id',
      partIIINarrative: 'Reviewed draft.',
      partIIIDrafts: [],
    });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it.each([{ complianceScore: 100 }, { analysisUnavailable: true }, null])(
    'does not persist missing narrative output: %j',
    async (value) => {
      mocks.generate.mockResolvedValue(value);
      const { result } = renderHook(() => useComplianceReport(input));
      await waitFor(() => expect(result.current.analysisFailed).toBe(true));
      expect(result.current.report).toBeNull();
      expect(mocks.save).not.toHaveBeenCalled();
    },
  );

  it('does not generate over an unreadable existing report', async () => {
    mocks.load.mockResolvedValue({ data: null, error: new Error('Read failed') });
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.analysisFailed).toBe(true);
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    mocks.load.mockResolvedValue({
      data: { id: 'existing-id', part_iii_narrative: 'Saved draft.' },
      error: null,
    });
    await act(async () => {
      await result.current.runAnalysis();
    });
    await waitFor(() => expect(result.current.narrative).toBe('Saved draft.'));
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('does not mark a failed save as persisted', async () => {
    mocks.save.mockResolvedValue({ data: null, error: new Error('Write failed') });
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.analyzing).toBe(false));
    await waitFor(() => expect(result.current.analysisFailed).toBe(true));
    expect(result.current.report?._dbId).toBeUndefined();
    expect(result.current.lastAnalyzed).toBeNull();
    expect(result.current.narrativeSaved).toBe(false);
    mocks.save.mockResolvedValue({ data: { id: 'retried-id' }, error: null });
    await act(async () => {
      await result.current.runAnalysis();
    });
    await waitFor(() => expect(result.current.report?._dbId).toBe('retried-id'));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(result.current.analysisFailed).toBe(false);
    expect(result.current.narrativeSaved).toBe(true);
  });

  it.each([
    { data: { id: 'saved-id' }, error: null, saved: true },
    { data: null, error: new Error('Update failed'), saved: false },
    { data: null, error: null, saved: false },
  ])('tracks edited text persistence: $saved', async ({ data, error, saved }) => {
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.report?._dbId).toBe('saved-id'));
    mocks.update.mockResolvedValue({ data, error });
    vi.useFakeTimers();
    try {
      act(() => result.current.updateNarrative('Edited text.'));
      expect(result.current.narrativeSaved).toBe(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      expect(result.current.narrativeSaved).toBe(saved);
      expect(result.current.narrative).toBe('Edited text.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the confirmed text saved when a rewrite provider fails', async () => {
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.report?._dbId).toBe('saved-id'));
    mocks.rewrite.mockRejectedValue(new Error('Provider unavailable'));
    await act(async () => {
      await result.current.handleRewrite('professional');
    });
    expect(result.current.narrative).toBe('Draft narrative.');
    expect(result.current.narrativeSaved).toBe(true);
    expect(result.current.draftError).toBe('generate');
  });

  it('does not bypass a failed read through a rewrite of local text', async () => {
    mocks.load.mockResolvedValue({ data: null, error: new Error('Read failed') });
    const { result } = renderHook(() => useComplianceReport(input));
    await waitFor(() => expect(result.current.draftError).toBe('read'));
    act(() => result.current.updateNarrative('Local text.'));
    await act(async () => {
      await result.current.handleRewrite('professional');
    });
    expect(mocks.rewrite).not.toHaveBeenCalled();
    expect(result.current.draftError).toBe('read');
    expect(result.current.narrativeSaved).toBe(false);
  });

  it('does not call report services without an organization', async () => {
    const { result } = renderHook(() => useComplianceReport({ ...input, nonprofit: null }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mocks.load).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('drops a late model response after switching organization', async () => {
    let resolveDraft: (value: typeof generated) => void = () => {};
    mocks.generate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        }),
    );
    const { result, rerender } = renderHook(
      ({ id }) => useComplianceReport({ ...input, nonprofit: { id } }),
      { initialProps: { id: 'org-a' } },
    );
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    mocks.load.mockResolvedValue({
      data: {
        id: 'org-b-report',
        part_iii_narrative: 'Other organization draft.',
        part_iii_drafts: [],
      },
      error: null,
    });
    rerender({ id: 'org-b' });
    await waitFor(() => expect(result.current.narrative).toBe('Other organization draft.'));
    await act(async () => {
      resolveDraft(generated);
    });
    expect(result.current.narrative).toBe('Other organization draft.');
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
