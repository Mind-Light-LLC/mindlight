import { describe, expect, it } from 'vitest';
import type { PhilEnvelope } from '@/types/philEnvelope';
import { mapPhilEnvelopeToTacticalShape } from './mapEnvelopeToTacticalShape';

function envelope(status: PhilEnvelope['status']): PhilEnvelope {
  return {
    version: 'PhilV3Envelope',
    status,
    skill: null,
    message: {
      text: 'I cannot do that from this workspace yet.',
      reasoningSummary: null,
      evidence: {
        citations: [],
        verdict: {
          enforced: false,
          ok: true,
          reason: null,
          factualClaimCount: 0,
          citedClaimCount: 0,
          valueFidelity: {
            enforced: false,
            resolved: false,
            ok: true,
            claims: [],
            divergentClaimKeys: [],
          },
        },
      },
    },
    artifacts: { taskActions: [], draftAction: null, cards: [] },
    meta: {
      runId: 'run-1',
      sessionId: null,
      channel: 'web',
      modelId: null,
      provider: null,
      latencyMs: null,
    },
  };
}

describe('capability gap offer', () => {
  const args = { nonprofitId: 'org-1', prompt: 'Compare two grant budgets' };

  it('makes an abstained request available for human-reviewed feedback', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope('abstained'), args);
    expect(shaped.unknownWorkflow).toBe(true);
    expect(shaped.workflowRequestDraft).toMatchObject({ promptExcerpt: args.prompt });
  });

  it('does not label completed or blocked turns as feature gaps', () => {
    for (const status of ['completed', 'blocked'] as const) {
      const shaped = mapPhilEnvelopeToTacticalShape(envelope(status), args);
      expect(shaped.unknownWorkflow).toBe(false);
      expect(shaped.workflowRequestDraft).toBeNull();
    }
  });
});
