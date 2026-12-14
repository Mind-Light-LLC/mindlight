import { describe, expect, it } from 'vitest';
import { buildFinalizeArtifactSpreads } from './finalizeArtifactSpreads';
import { pickTacticalArtifactsForMessage } from './pickTacticalArtifactsForMessage';

describe('buildFinalizeArtifactSpreads', () => {
  it('omits empty additive v3 arrays and unversioned drafts', () => {
    const tacticalArtifacts = pickTacticalArtifactsForMessage({
      response: {},
      data: {},
      envelope: undefined,
    });
    const out = buildFinalizeArtifactSpreads({
      response: { cards: [], clarifyQuestions: [], blocks: [], intakeForm: { version: 99 } },
      data: null,
      tacticalArtifacts,
      draftBundle: null,
      presentation: null,
    });
    expect(out.artifactSpreads).toEqual({});
    expect(out.typewriterArtifactsGuard.intakeForm).toBeUndefined();
  });

  it('spreads versioned drafts, non-empty cards/blocks, and actionType when present', () => {
    const response = {
      cards: [{ id: 'c1' }],
      blocks: [{ kind: 'prose' }],
      intakeForm: { version: 1, fields: [] },
      workBuilder: { version: 2, steps: [] },
      expenseRequestDraft: { version: 1, amount: 4200 },
      actionType: 'review_grant',
      cardData: { grantId: 'g-1' },
    };
    const tacticalArtifacts = pickTacticalArtifactsForMessage({
      response,
      data: {},
      envelope: undefined,
    });
    const out = buildFinalizeArtifactSpreads({
      response,
      data: null,
      tacticalArtifacts,
      draftBundle: { id: 'db-1' },
      presentation: { layout: 'compact' },
    });
    expect(out.artifactSpreads).toEqual({
      expenseRequestDraft: { version: 1, amount: 4200 },
      intakeForm: { version: 1, fields: [] },
      workBuilder: { version: 2, steps: [] },
      presentation: { layout: 'compact' },
      draftBundle: { id: 'db-1' },
      cards: [{ id: 'c1' }],
      blocks: [{ kind: 'prose' }],
      actionType: 'review_grant',
      cardData: { grantId: 'g-1' },
    });
  });

  it('spreads an ask-first creation draft only when it is an object', () => {
    const tacticalArtifacts = pickTacticalArtifactsForMessage({
      response: {},
      data: {},
      envelope: undefined,
    });
    const creationDraft = {
      capability: 'event-create',
      title: 'Donor Appreciation Brunch',
      fields: [{ key: 'start', label: 'Start time', state: 'empty' }],
    };
    const withDraft = buildFinalizeArtifactSpreads({
      response: { creationDraft },
      data: null,
      tacticalArtifacts,
      draftBundle: null,
      presentation: null,
    });
    expect(withDraft.artifactSpreads).toEqual({ creationDraft });
    for (const value of [null, 'draft', [creationDraft]]) {
      const out = buildFinalizeArtifactSpreads({
        response: { creationDraft: value },
        data: null,
        tacticalArtifacts,
        draftBundle: null,
        presentation: null,
      });
      expect(out.artifactSpreads).toEqual({});
    }
  });
});
