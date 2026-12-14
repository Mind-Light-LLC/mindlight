import { describe, expect, it } from 'vitest';
import {
  pickDraftActionFromArtifacts,
  pickTacticalArtifactsForMessage,
} from './pickTacticalArtifactsForMessage';

describe('pickTacticalArtifactsForMessage', () => {
  it('prefers response fields over data fallbacks', () => {
    const out = pickTacticalArtifactsForMessage({
      response: {
        activeEntities: [{ id: '1', kind: 'program', title: 'P' }],
        campaignDraft: {
          id: null,
          name: 'N',
          summary: '',
          status: '',
          campaignType: '',
          linkedProgramIds: [],
          linkedEventIds: [],
          shellCreated: false,
        },
      },
      data: {
        activeEntities: [],
        campaignDraft: null,
      },
    });
    expect(out.activeEntities).toHaveLength(1);
    expect(out.campaignDraft).not.toBeNull();
  });

  it('falls back to data when response omits fields', () => {
    const bundle = {
      staffEmailDraft: { subject: 's', body: 'b' },
      communityEmailDraft: { subject: 's2', body: 'b2' },
      sendPolicy: 'draft_and_approve' as const,
      approvalStatus: 'ready_for_review' as const,
      nextStepSummary: 'next',
    };
    const out = pickTacticalArtifactsForMessage({
      response: {},
      data: {
        communicationBundle: bundle,
        taskPlan: { summary: 'x', tasks: [] },
      },
    });
    expect(out.communicationBundle).toEqual(bundle);
    expect(out.taskPlan).toEqual({ summary: 'x', tasks: [] });
  });

  it('prefers envelope artifacts over response for campaign draft', () => {
    const fromEnv = {
      id: null,
      name: 'From envelope',
      summary: '',
      status: '',
      campaignType: '',
      linkedProgramIds: [],
      linkedEventIds: [],
      shellCreated: false,
    };
    const out = pickTacticalArtifactsForMessage({
      response: {
        campaignDraft: {
          id: null,
          name: 'From response',
          summary: '',
          status: '',
          campaignType: '',
          linkedProgramIds: [],
          linkedEventIds: [],
          shellCreated: false,
        },
      },
      data: {},
      envelope: { artifacts: { campaignDraft: fromEnv } },
    });
    expect(out.campaignDraft).toEqual(fromEnv);
  });

  it('normalizes missing activeEntities to empty array', () => {
    const out = pickTacticalArtifactsForMessage({ response: {}, data: {} });
    expect(out.activeEntities).toEqual([]);
  });
});

describe('pickDraftActionFromArtifacts', () => {
  it('reads draftAction from envelope artifacts first', () => {
    const draft = { title: 'T' };
    expect(
      pickDraftActionFromArtifacts({
        response: {},
        data: {},
        envelope: { artifacts: { draftAction: draft } },
      }),
    ).toEqual(draft);
  });
});
