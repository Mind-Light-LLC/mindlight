import { describe, expect, it } from 'vitest';
import { buildCompletedUiJobs } from './philJobs';

describe('buildCompletedUiJobs', () => {
  it('uses job-specific labels and evaluation state when available', () => {
    const jobs = buildCompletedUiJobs({
      assistantRunId: 'run-1',
      jobId: 'grant_pursuit_decision',
      jobLabel: 'Grant Pursuit Decision',
      prompt: 'Should we pursue this grant?',
      modeKey: 'grants',
      sourceTab: 'grants',
      workflowTrace: [{ detail: 'Resolved named job.', status: 'completed' }],
      calculationResults: [],
      missingData: [],
      sourceMode: 'internal_then_research',
      evaluation: {
        status: 'insufficient_verified_data',
        score: 0.3,
        blockers: ['Official source missing.'],
        missingEvidence: ['Official deadline and source evidence'],
        recommendedNextState: 'collect_more_verified_data',
      },
      evidenceBundle: {
        claims: ['Official source missing.'],
        citations: [],
        confidence: 0.25,
        freshness: null,
        sourceTrace: [],
        provisional: false,
      },
      toolTrace: [{ toolId: 'policy.job_router', label: 'Job-specific policy router' }],
      researchTrace: [{ toolId: 'web_grounded_search', citationsFound: 1 }],
    });

    expect(jobs[0]).toMatchObject({
      title: 'Grant Pursuit Decision',
      status: 'partial',
    });
    expect(jobs[0].checkedItems).toContain(
      'Escalated to OpenResearch after internal verification.',
    );
    expect(jobs[0].missingItems).toContain('Official source missing.');
  });

  it('surfaces phased operator pipeline summaries in the active job model', () => {
    const jobs = buildCompletedUiJobs({
      assistantRunId: 'run-2',
      prompt: 'Plan the next gala.',
      modeKey: 'events',
      phaseSummary: [
        {
          phase: 'understand',
          status: 'completed',
          confidence: 0.91,
          sourceCount: 2,
          rejectReasons: [],
        },
        {
          phase: 'materialize',
          status: 'failed',
          confidence: 0.68,
          sourceCount: 0,
          rejectReasons: ['sources are required when evidence claims are present.'],
        },
      ],
    });

    expect(jobs[0].phaseSummary).toHaveLength(2);
    expect(jobs[0].phaseItems).toContain('understand: completed, 91% confidence, 2 sources');
    expect(jobs[0].phaseItems[1]).toContain('materialize: failed, 68% confidence, 0 sources');
    expect(jobs[0].phaseItems[1]).toContain(
      'sources are required when evidence claims are present.',
    );
  });
});
