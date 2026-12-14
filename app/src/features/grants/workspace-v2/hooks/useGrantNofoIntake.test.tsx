import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * useGrantNofoIntake persists the normalized requirement rows after a successful
 * parse (no new LLM call; it reuses the parser output it already holds). These tests
 * assert that the intake path calls grantRequirementsApi.bulkInsert with the mapped
 * rows and delete-then-insert dedupe, and that a bulkInsert rejection is swallowed so
 * status still reaches `done` and onComplete still fires.
 */

const {
  grantsApi,
  grantRequirementsApi,
  grantEligibilityDecisionsApi,
  grantAuditEventsApi,
  getNonprofitById,
  assistantActions,
  intelligenceApi,
} = vi.hoisted(() => ({
  grantsApi: {
    parseRfpIntake: vi.fn(),
    findApplicationIdByGrant: vi.fn(),
    scaffoldWorkspace: vi.fn(),
    analyzeNofoEligibility: vi.fn(),
    updateApplication: vi.fn(),
  },
  grantRequirementsApi: {
    deleteForApplication: vi.fn(),
    bulkInsert: vi.fn(),
  },
  grantEligibilityDecisionsApi: {
    deleteForApplication: vi.fn(),
    bulkInsert: vi.fn(),
  },
  grantAuditEventsApi: {
    recordEvents: vi.fn(),
  },
  getNonprofitById: vi.fn(),
  assistantActions: {
    executeWorkItem: vi.fn(),
  },
  intelligenceApi: {
    rejectWorkItem: vi.fn(),
  },
}));

vi.mock('@api', () => ({
  grantsApi,
  grantRequirementsApi,
  grantEligibilityDecisionsApi,
  grantAuditEventsApi,
  getNonprofitById,
  assistantActions,
  intelligenceApi,
}));
vi.mock('../../utils/extractGrantPdfText', () => ({
  extractGrantPdfDocument: vi.fn(async () => ({ text: 'NOFO text', pageCount: 12 })),
  extractGrantPdfPlainText: vi.fn(async () => 'NOFO text'),
}));
vi.mock('./syncNofoTimelineMilestones', () => ({
  syncNofoTimelineMilestones: vi.fn(async () => undefined),
}));

import { useGrantNofoIntake } from './useGrantNofoIntake';

function pdfFile(): File {
  return new File(['x'], 'ford-foundation.pdf', { type: 'application/pdf' });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  grantsApi.parseRfpIntake.mockResolvedValue({
    data: {
      grant: {
        id: 'grant1',
        title: 'Ford Foundation',
        solicitation_parsed: {
          timeline: { application_deadline: '2026-08-01' },
          application_tasks: { narrative: [{ task: 'Project narrative', description: null }] },
        },
      },
    },
    error: null,
  });
  grantsApi.findApplicationIdByGrant.mockResolvedValue('app1');
  grantsApi.scaffoldWorkspace.mockResolvedValue(undefined);
  grantsApi.analyzeNofoEligibility.mockResolvedValue({
    data: {
      is_eligible: true,
      warnings: [],
      deadlines: [],
      required_documents: ['IRS determination letter'],
      budget_limits: { min: null, max: 50000, notes: '' },
      eligibility_trail: {
        version: 1,
        verdict: 'likely_eligible',
        criteria: [
          {
            label: '501(c)(3) status required',
            status: 'unknown',
            reason: 'Not stated in the profile.',
            citation: null,
          },
        ],
      },
    },
    error: null,
  });
  grantsApi.updateApplication.mockResolvedValue({ error: null });
  grantRequirementsApi.deleteForApplication.mockResolvedValue({ error: null });
  grantRequirementsApi.bulkInsert.mockResolvedValue({ error: null });
  grantEligibilityDecisionsApi.deleteForApplication.mockResolvedValue({ error: null });
  grantEligibilityDecisionsApi.bulkInsert.mockResolvedValue({ error: null });
  grantAuditEventsApi.recordEvents.mockResolvedValue({ error: null });
  getNonprofitById.mockResolvedValue({ id: 'org1', irs_subsection: '501c3' });
  assistantActions.executeWorkItem.mockResolvedValue({
    success: true,
    data: {
      grant: {
        id: 'grant1',
        title: 'Ford Foundation',
        solicitation_parsed: {
          timeline: { application_deadline: '2026-08-01' },
          application_tasks: { narrative: [{ task: 'Project narrative', description: null }] },
        },
      },
      applicationId: 'app1',
    },
    message: 'Approved',
  });
  intelligenceApi.rejectWorkItem.mockResolvedValue({ data: { ok: true }, error: null });
});

describe('useGrantNofoIntake requirements persistence', () => {
  it('deletes then bulk-inserts the mapped requirement rows after a parse', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    expect(grantRequirementsApi.deleteForApplication).toHaveBeenCalledWith('app1');
    expect(grantRequirementsApi.bulkInsert).toHaveBeenCalledTimes(1);
    const rows = grantRequirementsApi.bulkInsert.mock.calls[0][0] as Array<{ kind: string }>;
    const kinds = new Set(rows.map((r) => r.kind));
    expect(kinds.has('deadline')).toBe(true);
    expect(kinds.has('funding')).toBe(true);
    expect(kinds.has('section')).toBe(true);
    expect(kinds.has('attachment')).toBe(true);
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('swallows a requirements bulkInsert rejection so status still reaches done and onComplete fires', async () => {
    grantRequirementsApi.bulkInsert.mockRejectedValue(new Error('rls denied'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('useGrantNofoIntake eligibility decisions persistence', () => {
  it('deletes then bulk-inserts the decisions when the trail yields rows', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    expect(getNonprofitById).toHaveBeenCalledWith('org1');
    expect(grantEligibilityDecisionsApi.deleteForApplication).toHaveBeenCalledWith('app1');
    expect(grantEligibilityDecisionsApi.bulkInsert).toHaveBeenCalledTimes(1);
    const rows = grantEligibilityDecisionsApi.bulkInsert.mock.calls[0][0] as Array<{
      status: string;
      method: string;
    }>;
    // 501c3 subsection on the org resolves the unknown criterion to a deterministic pass.
    expect(rows[0].status).toBe('pass');
    expect(rows[0].method).toBe('deterministic');
    await waitFor(() => expect(result.current.status).toBe('done'));
  });

  it('writes no decisions when the parser returned no trail', async () => {
    grantsApi.analyzeNofoEligibility.mockResolvedValue({
      data: { is_eligible: true, warnings: [], deadlines: [], required_documents: [] },
      error: null,
    });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    expect(grantEligibilityDecisionsApi.bulkInsert).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.status).toBe('done'));
  });

  it('warns and continues when the decisions bulkInsert rejects', async () => {
    grantEligibilityDecisionsApi.bulkInsert.mockRejectedValue(new Error('rls denied'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('useGrantNofoIntake eligibility failure surfacing', () => {
  it('reports eligibilityError: null on the happy path', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ eligibilityError: null }));
    expect(onComplete.mock.calls[0][0].eligibility).not.toBeNull();
  });

  it('surfaces an eligibilityError when the analyze call returns an error', async () => {
    grantsApi.analyzeNofoEligibility.mockResolvedValue({
      data: null,
      error: { message: 'No endpoints found for anthropic/claude-3.5-sonnet' },
    });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    // Fail-soft: the application is still created and completion still fires.
    await waitFor(() => expect(result.current.status).toBe('done'));
    const payload = onComplete.mock.calls[0][0];
    expect(payload.eligibility).toBeNull();
    expect(typeof payload.eligibilityError).toBe('string');
    expect(payload.eligibilityError.length).toBeGreaterThan(0);
  });

  it('surfaces an eligibilityError when the analyze call rejects', async () => {
    grantsApi.analyzeNofoEligibility.mockRejectedValue(new Error('network died'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    const payload = onComplete.mock.calls[0][0];
    expect(payload.eligibility).toBeNull();
    expect(typeof payload.eligibilityError).toBe('string');
    expect(payload.eligibilityError.length).toBeGreaterThan(0);
  });

  it('treats a response without a boolean verdict as unusable', async () => {
    grantsApi.analyzeNofoEligibility.mockResolvedValue({ data: {}, error: null });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ eligibility: null, eligibilityError: expect.any(String) }),
    );
  });
});

describe('useGrantNofoIntake audit emit', () => {
  it('emits one ingestion and one eligibility audit event with the expected counts', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    expect(grantAuditEventsApi.recordEvents).toHaveBeenCalledTimes(1);
    const batch = grantAuditEventsApi.recordEvents.mock.calls[0][0] as Array<{
      event_type: string;
      actor_id: string | null;
      detail: Record<string, unknown>;
    }>;
    expect(batch).toHaveLength(2);
    const ingestion = batch.find((e) => e.event_type === 'ingestion');
    const eligibility = batch.find((e) => e.event_type === 'eligibility');
    expect(ingestion).toBeDefined();
    expect(ingestion?.actor_id).toBeNull();
    // The ingestion count matches the rows the requirements mapper produced (no
    // separate computation): assert it tracks the bulkInsert payload length.
    const insertedRows = grantRequirementsApi.bulkInsert.mock.calls[0][0] as unknown[];
    expect(ingestion?.detail.requirement_count).toBe(insertedRows.length);
    expect(eligibility).toBeDefined();
    expect(eligibility?.actor_id).toBeNull();
    expect(eligibility?.detail.warning_count).toBe(0);
  });

  it('does not fail the intake when the audit emit rejects', async () => {
    grantAuditEventsApi.recordEvents.mockRejectedValue(new Error('audit down'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'app1' }));
  });

  it('records a failed eligibility audit state when analysis did not finish', async () => {
    grantsApi.analyzeNofoEligibility.mockResolvedValue({
      data: null,
      error: { message: 'provider unavailable' },
    });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));

    const batch = grantAuditEventsApi.recordEvents.mock.calls[0][0] as Array<{
      event_type: string;
      summary: string;
      detail: Record<string, unknown>;
    }>;
    const eligibility = batch.find((event) => event.event_type === 'eligibility');
    expect(eligibility?.summary).toMatch(/did not finish/i);
    expect(eligibility?.detail.analysis_status).toBe('failed');
    expect(eligibility?.detail.has_trail).toBe(false);
  });
});

describe('useGrantNofoIntake step outcomes', () => {
  it('reports every post-parse step ok on the happy path', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    const outcomes = onComplete.mock.calls[0][0].stepOutcomes as Array<{
      step: string;
      ok: boolean;
      message: string | null;
    }>;
    expect(outcomes.map((o) => o.step).sort()).toEqual(
      ['audit', 'decisions', 'eligibility', 'requirements', 'scaffold', 'timeline'].sort(),
    );
    expect(outcomes.every((o) => o.ok && o.message === null)).toBe(true);
  });

  it('marks scaffold failed when scaffoldWorkspace rejects, still creating the application', async () => {
    grantsApi.scaffoldWorkspace.mockRejectedValue(new Error('rls denied'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    // Continue-on-failure holds: the run still settles and the row is reachable.
    await waitFor(() => expect(result.current.status).toBe('done'));
    const payload = onComplete.mock.calls[0][0];
    expect(payload.applicationId).toBe('app1');
    const outcomes = payload.stepOutcomes as Array<{
      step: string;
      ok: boolean;
      message: string | null;
    }>;
    const scaffold = outcomes.find((o) => o.step === 'scaffold');
    expect(scaffold?.ok).toBe(false);
    expect(scaffold?.message).toBe('rls denied');
    // The timeline mirror only needs the derived milestone seeds, so it is
    // still attempted and still succeeds when only the scaffold write failed.
    expect(outcomes.find((o) => o.step === 'timeline')?.ok).toBe(true);
  });

  it('marks requirements failed when bulkInsert returns an error envelope', async () => {
    grantRequirementsApi.bulkInsert.mockResolvedValue({
      error: { message: 'permission denied' },
    });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    const outcomes = onComplete.mock.calls[0][0].stepOutcomes as Array<{
      step: string;
      ok: boolean;
      message: string | null;
    }>;
    const requirements = outcomes.find((o) => o.step === 'requirements');
    expect(requirements?.ok).toBe(false);
    expect(requirements?.message).toBe('permission denied');
  });

  it('marks requirements failed when bulkInsert rejects', async () => {
    grantRequirementsApi.bulkInsert.mockRejectedValue(new Error('network died'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    const outcomes = onComplete.mock.calls[0][0].stepOutcomes as Array<{
      step: string;
      ok: boolean;
    }>;
    expect(outcomes.find((o) => o.step === 'requirements')?.ok).toBe(false);
    // The unrelated steps still report their own truth.
    expect(outcomes.find((o) => o.step === 'scaffold')?.ok).toBe(true);
    expect(outcomes.find((o) => o.step === 'audit')?.ok).toBe(true);
  });

  it('marks eligibility failed in the outcomes when the analysis did not finish', async () => {
    grantsApi.analyzeNofoEligibility.mockRejectedValue(new Error('provider down'));
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    const outcomes = onComplete.mock.calls[0][0].stepOutcomes as Array<{
      step: string;
      ok: boolean;
    }>;
    expect(outcomes.find((o) => o.step === 'eligibility')?.ok).toBe(false);
    // No trail means nothing for decisions to persist, which is not a failure.
    expect(outcomes.find((o) => o.step === 'decisions')?.ok).toBe(true);
  });
});

describe('useGrantNofoIntake uploaded-document state', () => {
  it('exposes the uploaded document so the tab can show what landed', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));

    expect(result.current.document).not.toBeNull();
    expect(result.current.document?.fileName).toBe('ford-foundation.pdf');
    expect(result.current.document?.pageCount).toBe(12);
    expect(result.current.document?.applicationId).toBe('app1');
    expect(result.current.document?.grantTitle).toBe('Ford Foundation');
    expect(result.current.document?.isEligible).toBe(true);
  });

  it('accepts a second upload after the first one finished', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(result.current.isBusy).toBe(false);

    const second = {
      length: 1,
      0: new File(['y'], 'second-nofo.pdf', { type: 'application/pdf' }),
      item: () => null,
    } as unknown as FileList;

    await act(async () => {
      result.current.handleFiles(second);
    });
    await waitFor(() => expect(grantsApi.parseRfpIntake).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.document?.fileName).toBe('second-nofo.pdf'));
  });

  it('clearDocument returns the tab to its empty upload state', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));
    await act(async () => {
      await result.current.processFile(pdfFile());
    });
    await waitFor(() => expect(result.current.document).not.toBeNull());

    act(() => {
      result.current.clearDocument();
    });
    expect(result.current.document).toBeNull();
    expect(result.current.status).toBe('idle');
  });
});

describe('useGrantNofoIntake staged NOFO flow', () => {
  const stagedResponse = {
    ok: true,
    staged: true,
    duplicate: false,
    workItemId: 'wi-nofo-1',
    proposal: {
      title: 'Ford Foundation Staged',
      funderName: 'Ford Foundation',
      solicitationParsed: {
        timeline: { application_deadline: '2026-08-01' },
        application_tasks: { narrative: [{ task: 'Project narrative', description: null }] },
      },
    },
    intake: { keyRequirementCount: 1, narrativePromptCount: 1 },
  };

  it('stages without writing grant or workspace rows until commitStaged is called', async () => {
    grantsApi.parseRfpIntake.mockResolvedValue({ data: stagedResponse, error: null });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));

    await act(async () => {
      await result.current.processFile(pdfFile());
    });

    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(grantsApi.analyzeNofoEligibility).toHaveBeenCalledTimes(1);
    expect(grantsApi.findApplicationIdByGrant).not.toHaveBeenCalled();
    expect(grantsApi.scaffoldWorkspace).not.toHaveBeenCalled();
    expect(grantsApi.updateApplication).not.toHaveBeenCalled();
    expect(grantRequirementsApi.bulkInsert).not.toHaveBeenCalled();
    expect(grantEligibilityDecisionsApi.bulkInsert).not.toHaveBeenCalled();
    expect(grantAuditEventsApi.recordEvents).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: '',
        stagedWorkItemId: 'wi-nofo-1',
        grantTitle: 'Ford Foundation Staged',
      }),
    );

    await act(async () => {
      const committed = await result.current.commitStaged('wi-nofo-1');
      expect(committed.applicationId).toBe('app1');
    });

    expect(assistantActions.executeWorkItem).toHaveBeenCalledWith('wi-nofo-1');
    expect(grantsApi.scaffoldWorkspace).toHaveBeenCalledTimes(1);
    expect(grantRequirementsApi.bulkInsert).toHaveBeenCalledTimes(1);
    expect(grantEligibilityDecisionsApi.bulkInsert).toHaveBeenCalledTimes(1);
    expect(grantAuditEventsApi.recordEvents).toHaveBeenCalledTimes(1);
    expect(result.current.document?.applicationId).toBe('app1');
  });

  it('aborts commitStaged before any workspace write when approval fails', async () => {
    grantsApi.parseRfpIntake.mockResolvedValue({ data: stagedResponse, error: null });
    assistantActions.executeWorkItem.mockResolvedValue({
      success: false,
      data: null,
      message: 'Approver permission required.',
    });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));

    await act(async () => {
      await result.current.processFile(pdfFile());
    });

    await expect(result.current.commitStaged('wi-nofo-1')).rejects.toThrow(
      'Approver permission required.',
    );
    expect(grantsApi.scaffoldWorkspace).not.toHaveBeenCalled();
    expect(grantRequirementsApi.bulkInsert).not.toHaveBeenCalled();
  });

  it('discardStaged rejects the staged work item with zero grant writes', async () => {
    grantsApi.parseRfpIntake.mockResolvedValue({ data: stagedResponse, error: null });
    const onComplete = vi.fn();
    const { result } = renderHook(() => useGrantNofoIntake({ nonprofitId: 'org1', onComplete }));

    await act(async () => {
      await result.current.processFile(pdfFile());
    });

    await act(async () => {
      await result.current.discardStaged('wi-nofo-1');
    });

    expect(intelligenceApi.rejectWorkItem).toHaveBeenCalledWith({
      workItemId: 'wi-nofo-1',
      resolutionNote: 'Discarded from NOFO intake modal.',
    });
    expect(grantsApi.scaffoldWorkspace).not.toHaveBeenCalled();
  });
});
