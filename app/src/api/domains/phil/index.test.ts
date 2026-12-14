import { describe, expect, it } from 'vitest';
import * as philBarrel from './index';
import {
  intelligenceApi,
  mintPhilVoiceSession,
  philUsageApi,
  philOrgSkillsApi,
  philInsightsApi,
  philLlmHealthApi,
  continualLoopMetricsApi,
  philGrantPlaybooksApi,
  PHIL_OPS_ACTIONS,
  queryPrograms,
  logPhilInteraction,
} from '@api';

/**
 * The Phil-domain sub-barrel aggregates every Phil / intelligence re-export that used
 * to live inline in `src/api/index.ts`. These tests prove the sub-barrel is complete
 * AND that the public `@api` path is unchanged: extracting the blocks into
 * `./domains/phil` must not break `import { intelligenceApi } from '@api'`.
 */

describe('phil-domain sub-barrel', () => {
  it('re-exports every prior Phil value API', () => {
    expect(philBarrel.intelligenceApi).toBeDefined();
    expect(philBarrel.philUsageApi).toBeDefined();
    expect(philBarrel.philOrgSkillsApi).toBeDefined();
    expect(philBarrel.philInsightsApi).toBeDefined();
    expect(philBarrel.philLlmHealthApi).toBeDefined();
    expect(philBarrel.continualLoopMetricsApi).toBeDefined();
    expect(philBarrel.philGrantPlaybooksApi).toBeDefined();
    expect(philBarrel.agentTasksApi).toBeDefined();
  });

  it('re-exports the autonomy, operator-client, and structured-query helpers', () => {
    expect(philBarrel.autonomyRequiresApproval).toBeTypeOf('function');
    expect(philBarrel.PHIL_AUTONOMY_LEVELS).toBeDefined();
    expect(philBarrel.forgetPhilMemoryEntry).toBeTypeOf('function');
    expect(philBarrel.logPhilInteraction).toBeTypeOf('function');
    expect(philBarrel.updatePhilInteractionFeedback).toBeTypeOf('function');
    expect(philBarrel.queryPrograms).toBeTypeOf('function');
    expect(philBarrel.queryOrgRollup).toBeTypeOf('function');
    expect(philBarrel.buildPhilCommitInvokeArgs).toBeTypeOf('function');
    expect(philBarrel.PHIL_OPS_ACTIONS).toBeDefined();
    expect(philBarrel.DONATION_SUMMARY_COLUMNS).toBeDefined();
  });

  it('keeps the public @api import path identical after the extraction', () => {
    expect(intelligenceApi).toBe(philBarrel.intelligenceApi);
    expect(mintPhilVoiceSession).toBe(philBarrel.mintPhilVoiceSession);
    expect(mintPhilVoiceSession).toBeTypeOf('function');
    expect(philUsageApi).toBe(philBarrel.philUsageApi);
    expect(philOrgSkillsApi).toBe(philBarrel.philOrgSkillsApi);
    expect(philInsightsApi).toBe(philBarrel.philInsightsApi);
    expect(philLlmHealthApi).toBe(philBarrel.philLlmHealthApi);
    expect(continualLoopMetricsApi).toBe(philBarrel.continualLoopMetricsApi);
    expect(philGrantPlaybooksApi).toBe(philBarrel.philGrantPlaybooksApi);
    expect(PHIL_OPS_ACTIONS).toBe(philBarrel.PHIL_OPS_ACTIONS);
    expect(queryPrograms).toBe(philBarrel.queryPrograms);
    expect(logPhilInteraction).toBe(philBarrel.logPhilInteraction);
  });
});
