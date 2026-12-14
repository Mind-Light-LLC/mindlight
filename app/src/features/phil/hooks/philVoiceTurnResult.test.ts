import { describe, expect, it } from 'vitest';
import { extractVoiceTurnResult } from './philVoiceTurnResult';

describe('philVoiceTurnResult', () => {
  it('extracts message text, cards, blocks, clarify questions, and evidence verdict cleanly', () => {
    const out = extractVoiceTurnResult({
      message: {
        text: '  Two grants are open.  ',
        blocks: [{ kind: 'prose', markdown: 'Grant summary' }],
        evidence: {
          verdict: {
            enforced: true,
            ok: true,
            reason: null,
            factualClaimCount: 1,
            citedClaimCount: 1,
            valueFidelity: {
              enforced: true,
              resolved: true,
              ok: true,
              divergentClaimKeys: [],
            },
          },
        },
      },
      artifacts: {
        cards: [{ id: 'c1', kind: 'metric', title: 'Open' }],
        questions: [{ header: 'Next', question: 'Draft?', options: [{ label: 'Yes' }] }],
      },
    });

    expect(out.text).toBe('Two grants are open.');
    expect(out.cards).toEqual([{ id: 'c1', kind: 'metric', title: 'Open' }]);
    expect(out.blocks).toEqual([{ kind: 'prose', markdown: 'Grant summary' }]);
    expect(out.clarifyQuestions).toHaveLength(1);
    expect(out.evidenceVerdict?.ok).toBe(true);
    expect(out.draftAction).toBeNull();
    expect(out.taskActions).toBeUndefined();
  });

  it('extracts staged draftAction and taskActions from artifacts', () => {
    const out = extractVoiceTurnResult({
      message: { text: 'I staged that grant submission. Tap Confirm on screen to submit.' },
      artifacts: {
        draftAction: { kind: 'grant_submit', applicationId: 'app-1' },
        taskActions: [
          {
            v: 1,
            stepIndex: 0,
            actionKind: 'navigate',
            target: 'grants',
            risk: 'auto_safe',
            args: {},
          },
        ],
      },
    });

    expect(out.draftAction).toEqual({ kind: 'grant_submit', applicationId: 'app-1' });
    expect(out.taskActions).toEqual([
      {
        v: 1,
        stepIndex: 0,
        actionKind: 'navigate',
        target: 'grants',
        risk: 'auto_safe',
        args: {},
      },
    ]);
  });
});
