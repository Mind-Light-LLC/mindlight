import { describe, expect, it } from 'vitest';
import type { PhilEnvelope } from '@/types/philEnvelope';
import { mapPhilEnvelopeToTacticalShape } from './mapEnvelopeToTacticalShape';

function baseEnvelope(overrides: Partial<PhilEnvelope> = {}): PhilEnvelope {
  return {
    version: 'PhilV3Envelope',
    status: 'completed',
    skill: null,
    message: {
      text: 'Here is what you can do next.',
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
      runId: 'run-ws-1',
      sessionId: null,
      channel: 'web',
      modelId: null,
      provider: null,
      latencyMs: null,
    },
    ...overrides,
  };
}

describe('mapPhilEnvelopeToTacticalShape workspaceActions and upload safety net', () => {
  it('maps artifacts.workspaceActions first ahead of followUps, deduped and capped at 3', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      {
        ...baseEnvelope(),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          workspaceActions: [
            {
              kind: 'open_file_upload',
              label: 'Upload NOFO PDF',
              scope: 'grants',
              accept: '.pdf',
            },
            {
              kind: 'open_file_upload',
              label: '  upload nofo pdf  ',
              scope: 'grants',
            },
            {
              kind: 'stage_standing_task',
              label: 'Watch grant deadlines weekly',
              prompt: 'Watch our upcoming grant deadlines every Monday morning.',
            },
            { kind: 'invalid_kind', label: 'Ignored' },
          ],
          followUps: ['Upload NOFO PDF', 'Show active grant awards', 'Fourth item dropped by cap'],
        },
      },
      { nonprofitId: 'np-1', prompt: 'Help me review our grant pipeline' },
    );

    expect(shaped.uiActions).toHaveLength(3);
    expect(shaped.uiActions[0]).toMatchObject({
      type: 'open_file_upload',
      label: 'Upload NOFO PDF',
      scope: 'grants',
      accept: '.pdf',
    });
    expect(shaped.uiActions[1]).toMatchObject({
      type: 'stage_standing_task',
      label: 'Watch grant deadlines weekly',
      prompt: 'Watch our upcoming grant deadlines every Monday morning.',
    });
    expect(shaped.uiActions[2]).toMatchObject({
      type: 'seed_followup',
      label: 'Show active grant awards',
    });
  });

  it('supports all workspaceActions variants including grant creation and trigger_export', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      {
        ...baseEnvelope(),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          workspaceActions: [
            { kind: 'open_creation_flow', label: 'New grant application', entityKind: 'grant' },
            { kind: 'trigger_export', label: 'Export spend CSV', exportKind: 'grant_spend_csv' },
            { kind: 'open_team_invite', label: 'Invite finance lead' },
          ],
        },
      },
      { nonprofitId: 'np-1', prompt: 'Set up our grants workflow' },
    );

    expect(shaped.uiActions).toEqual([
      expect.objectContaining({
        type: 'open_creation_flow',
        label: 'New grant application',
        entityKind: 'grant',
      }),
      expect.objectContaining({
        type: 'trigger_export',
        label: 'Export spend CSV',
        exportKind: 'grant_spend_csv',
      }),
      expect.objectContaining({
        type: 'open_team_invite',
        label: 'Invite finance lead',
      }),
    ]);
  });

  it('activates the deterministic upload and cloud drive safety net when workspaceActions is absent on an upload or drive prompt', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      {
        ...baseEnvelope(),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          followUps: ['Generic follow up'],
        },
      },
      {
        nonprofitId: 'np-1',
        prompt: 'Can I upload PDFs here or connect Google Drive and OneDrive?',
      },
    );

    expect(shaped.uiActions).toEqual([
      expect.objectContaining({
        type: 'open_file_upload',
        label: 'Upload files here',
        scope: 'general',
      }),
      expect.objectContaining({
        type: 'open_integration_connect',
        label: 'Connect Google Drive',
        provider: 'googledrive',
      }),
      expect.objectContaining({
        type: 'open_integration_connect',
        label: 'Connect Outlook or OneDrive',
        provider: 'sharepoint',
      }),
    ]);
  });
});
