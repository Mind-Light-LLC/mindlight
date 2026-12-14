import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  grantsApi,
  grantRequirementsApi,
  grantEligibilityDecisionsApi,
  grantAuditEventsApi,
  getNonprofitById,
} = vi.hoisted(() => ({
  grantsApi: {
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
}));

vi.mock('@api', () => ({
  grantsApi,
  grantRequirementsApi,
  grantEligibilityDecisionsApi,
  grantAuditEventsApi,
  getNonprofitById,
}));

vi.mock('./syncNofoTimelineMilestones', () => ({
  syncNofoTimelineMilestones: vi.fn(async () => undefined),
}));

import { commitNofoWorkspace, runNofoEligibilityAnalysis } from './commitNofoWorkspace';

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  grantsApi.scaffoldWorkspace.mockResolvedValue({ skipped: false });
  grantsApi.updateApplication.mockResolvedValue({ error: null });
  grantsApi.analyzeNofoEligibility.mockResolvedValue({
    data: {
      is_eligible: true,
      warnings: [],
      deadlines: ['2026-08-01'],
      required_documents: ['IRS letter'],
      eligibility_trail: {
        version: 1,
        verdict: 'likely_eligible',
        criteria: [{ label: '501(c)(3)', status: 'unknown', reason: 'Unstated', citation: null }],
      },
    },
    error: null,
  });
  grantRequirementsApi.deleteForApplication.mockResolvedValue({ error: null });
  grantRequirementsApi.bulkInsert.mockResolvedValue({ error: null });
  grantEligibilityDecisionsApi.deleteForApplication.mockResolvedValue({ error: null });
  grantEligibilityDecisionsApi.bulkInsert.mockResolvedValue({ error: null });
  grantAuditEventsApi.recordEvents.mockResolvedValue({ error: null });
  getNonprofitById.mockResolvedValue({ id: 'org-1', irs_subsection: '501c3' });
});

describe('commitNofoWorkspace', () => {
  it('scaffolds workspace, updates application, persists requirements/decisions, and emits audit', async () => {
    const analyzed = await runNofoEligibilityAnalysis('org-1', 'NOFO guideline text');
    expect(analyzed.eligibility?.isEligible).toBe(true);

    const res = await commitNofoWorkspace({
      applicationId: 'app-1',
      nonprofitId: 'org-1',
      fileName: 'stem.pdf',
      grantTitle: 'STEM Grant',
      solicParsed: {
        timeline: { application_deadline: '2026-08-01' },
        application_tasks: { narrative: [{ task: 'Summary', description: null }] },
      },
      analyzed,
    });

    expect(grantsApi.scaffoldWorkspace).toHaveBeenCalledTimes(1);
    expect(grantsApi.updateApplication).toHaveBeenCalledWith(
      'app-1',
      expect.objectContaining({ reminder_date: '2026-08-01' }),
    );
    expect(grantRequirementsApi.deleteForApplication).toHaveBeenCalledWith('app-1');
    expect(grantRequirementsApi.bulkInsert).toHaveBeenCalledTimes(1);
    expect(grantEligibilityDecisionsApi.deleteForApplication).toHaveBeenCalledWith('app-1');
    expect(grantEligibilityDecisionsApi.bulkInsert).toHaveBeenCalledTimes(1);
    expect(grantAuditEventsApi.recordEvents).toHaveBeenCalledTimes(1);
    expect(res.stepOutcomes.every((s) => s.ok)).toBe(true);
  });

  it('continues on scaffold failure and records partial step outcomes', async () => {
    grantsApi.scaffoldWorkspace.mockRejectedValue(new Error('rls denied'));
    const analyzed = await runNofoEligibilityAnalysis('org-1', 'NOFO guideline text');

    const res = await commitNofoWorkspace({
      applicationId: 'app-1',
      nonprofitId: 'org-1',
      fileName: 'stem.pdf',
      grantTitle: 'STEM Grant',
      solicParsed: null,
      analyzed,
    });

    expect(res.stepOutcomes.find((s) => s.step === 'scaffold')).toEqual({
      step: 'scaffold',
      ok: false,
      message: 'rls denied',
    });
    expect(res.stepOutcomes.find((s) => s.step === 'audit')?.ok).toBe(true);
  });
});
