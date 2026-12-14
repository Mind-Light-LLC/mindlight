import { describe, expect, it } from 'vitest';
import { normalizePhilEnvelope } from './philEnvelope';

describe('normalizePhilEnvelope', () => {
  it('prefers the canonical envelope when present', () => {
    const envelope = normalizePhilEnvelope(
      {
        envelope: {
          version: 'PhilResponseEnvelopeV1',
          mode: 'tactical',
          status: 'completed',
          message: {
            text: 'Operator reply',
            reasoningSummary: { summary: 'grounded' },
            sourceCitations: [{ label: 'Org profile' }],
          },
          run: {
            assistantRunId: 'run-1',
            taskStateId: 'task-1',
            uiJobs: [{ id: 'job-1' }],
            workflowTrace: [{ detail: 'understand' }],
            phaseSummary: [{ phase: 'understand' }],
            circuitEvents: [{ state: 'closed' }],
            calculationResults: [{ label: 'coverage' }],
            memoryPromotions: [{ scope: 'org' }],
            missingData: [{ field: 'deadline' }],
            persistence: { saved: true },
            operatorPipelineVersion: 1,
            quota: { allowed: true },
          },
          artifacts: {
            draftAction: { title: 'Draft campaign' },
            approvalPacket: null,
            eventDraft: null,
            programDraft: null,
            campaignDraft: { name: 'Spring Appeal' },
            activeEntities: [{ id: 'campaign-1' }],
            communicationBundle: null,
            taskPlan: null,
            taskActions: null,
            workflowRequestDraft: null,
          },
          uiActions: [
            {
              type: 'open_creation_flow',
              label: 'Open Campaign Draft',
              entityKind: 'campaign',
              presentation: 'modal',
              prefill: { name: 'Spring Appeal' },
              gate: {
                activityKey: 'open_creation_flow:campaign',
                availability: 'available',
                reasonCode: 'available',
                reasonText: 'ready',
                upgradePath: null,
                requestAccessHint: null,
              },
            },
          ],
        },
      },
      'assist',
    );

    expect(envelope.mode).toBe('tactical');
    expect(envelope.message.text).toBe('Operator reply');
    expect(envelope.uiActions).toHaveLength(1);
    expect(envelope.artifacts.campaignDraft).toEqual({ name: 'Spring Appeal' });
  });

  it('builds a canonical fallback envelope from legacy top-level fields', () => {
    const envelope = normalizePhilEnvelope(
      {
        response: 'Legacy reply',
        assistantRunId: 'run-2',
        uiActions: [
          {
            type: 'seed_followup',
            label: 'Refine prompt',
            prompt: 'Tell me more about the event budget.',
            submit: false,
            gate: {
              activityKey: 'seed_followup:grant_discovery',
              availability: 'available',
              reasonCode: 'available',
              reasonText: 'ready',
              upgradePath: null,
              requestAccessHint: null,
            },
          },
        ],
        phaseSummary: [{ phase: 'understand', status: 'completed' }],
      },
      'assist',
    );

    expect(envelope.version).toBe('PhilResponseEnvelopeV1');
    expect(envelope.mode).toBe('assist');
    expect(envelope.message.text).toBe('Legacy reply');
    expect(envelope.run.assistantRunId).toBe('run-2');
    expect(envelope.uiActions[0]?.type).toBe('seed_followup');
  });

  it('carries message.grounding through the canonical envelope', () => {
    const envelope = normalizePhilEnvelope({
      envelope: {
        version: 'PhilResponseEnvelopeV1',
        mode: 'tactical',
        status: 'completed',
        message: {
          text: 'Grounded reply',
          reasoningSummary: null,
          sourceCitations: [{ id: 'c1', label: 'IRS 990' }],
          grounding: {
            status: 'verified',
            claims: [{ text: 'Grounded reply', status: 'verified', citationIds: ['c1'] }],
          },
        },
      },
    });

    expect(envelope.message.grounding?.status).toBe('verified');
    expect(envelope.message.grounding?.claims).toHaveLength(1);
  });
});
