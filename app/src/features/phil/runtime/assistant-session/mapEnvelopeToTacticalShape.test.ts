import { describe, expect, it } from 'vitest';
import { mapPhilEnvelopeToTacticalShape } from './mapEnvelopeToTacticalShape';
import type { PhilCard, PhilEnvelope } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';

const BASE_ARGS = { nonprofitId: 'np-1', prompt: 'Tell me about our programs' };

function envelope(overrides: Partial<PhilEnvelope>): PhilEnvelope {
  return {
    version: 'PhilV3Envelope',
    status: 'completed',
    skill: null,
    message: {
      text: 'Here is what I found.',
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
      runId: 'run-7',
      sessionId: null,
      channel: 'web',
      modelId: null,
      provider: null,
      latencyMs: null,
    },
    ...overrides,
  };
}

const SAMPLE_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Open the grants tab',
  actionKind: 'navigate',
  target: 'grants',
  args: {},
  risk: 'read_only',
};

describe('mapPhilEnvelopeToTacticalShape', () => {
  it('maps text, runId, citations, taskActions, draftAction, and cards', () => {
    const card: PhilCard = { id: 'c1', kind: 'summary', title: 'Program summary' };
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        message: {
          text: 'We run three programs.',
          reasoningSummary: 'summary',
          evidence: {
            citations: [{ kind: 'program', programId: 'prog-9', sourceClass: 'verified_internal' }],
            verdict: {
              enforced: true,
              ok: true,
              reason: null,
              factualClaimCount: 1,
              citedClaimCount: 1,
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
        artifacts: {
          taskActions: [SAMPLE_ACTION],
          draftAction: { kind: 'phil_work_item_draft', id: 'wi-1' },
          cards: [card],
        },
      }),
      BASE_ARGS,
    );

    expect(shaped.envelope.message.text).toBe('We run three programs.');
    expect(shaped.assistantRunId).toBeNull();
    expect(shaped.reasoningSummary).toBe('summary');
    expect(shaped.sourceCitations).toHaveLength(1);
    expect((shaped.sourceCitations[0] as { citationId: string }).citationId).toBe('program:prog-9');
    expect(shaped.taskActions).toEqual([SAMPLE_ACTION]);
    expect(shaped.envelope.artifacts.draftAction).toEqual({
      kind: 'phil_work_item_draft',
      id: 'wi-1',
    });
    expect(shaped.cards).toEqual([card]);
    expect(shaped.uiJobs?.[0]?.draftAction).toEqual({ kind: 'phil_work_item_draft', id: 'wi-1' });
  });

  it('maps status: completed and uses the correlation id only for local UI identity', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({ status: 'completed' }), BASE_ARGS);
    expect(shaped.status).toBe('completed');
    expect(shaped.uiJobs?.[0]?.id).toBe('phil-run-7');
    expect(shaped.assistantRunId).toBeNull();
  });

  it('maps status: abstained to the abstain copy, NOT a fake success', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        status: 'abstained',
        message: {
          text: '',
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
      }),
      BASE_ARGS,
    );
    expect(shaped.status).toBe('abstained');
    expect(shaped.uiJobs?.[0]?.status).toBe('abstained');
    expect(shaped.envelope.message.text).toMatch(/held off/i);
    expect(shaped.envelope.message.text).not.toBe('');
  });

  it('maps status: blocked to the blocked copy', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        status: 'blocked',
        message: {
          text: '',
          reasoningSummary: null,
          evidence: {
            citations: [],
            verdict: {
              enforced: true,
              ok: false,
              reason: 'no evidence',
              factualClaimCount: 1,
              citedClaimCount: 0,
              valueFidelity: {
                enforced: false,
                resolved: false,
                ok: false,
                claims: [],
                divergentClaimKeys: [],
              },
            },
          },
        },
      }),
      BASE_ARGS,
    );
    expect(shaped.status).toBe('blocked');
    expect(shaped.uiJobs?.[0]?.status).toBe('blocked');
    expect(shaped.envelope.message.text).toMatch(/could not complete/i);
  });

  it('maps status: clarify to a clarify prompt, not an answer', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        status: 'clarify',
        message: {
          text: '',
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
      }),
      BASE_ARGS,
    );
    expect(shaped.status).toBe('clarify');
    expect(shaped.uiJobs?.[0]?.status).toBe('clarify');
    expect(shaped.envelope.message.text).toMatch(/get this right/i);
  });

  it('uses the card shim when completed text is empty but a card is present', () => {
    const card: PhilCard = { id: 'c2', kind: 'form', title: 'Intake', fields: [] };
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        status: 'completed',
        message: {
          text: '',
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
        artifacts: { taskActions: [], draftAction: null, cards: [card] },
      }),
      BASE_ARGS,
    );
    expect(shaped.envelope.message.text).toMatch(/card below/i);
    expect(shaped.cards).toEqual([card]);
  });

  it('maps v2-only fields v3 lacks to null / empty (UI tolerates null)', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({}), BASE_ARGS);
    expect(shaped.intakeForm).toBeNull();
    expect(shaped.workBuilder).toBeNull();
    expect(shaped.programArtifactDraft).toBeNull();
    expect(shaped.vendorArtifactDraft).toBeNull();
    expect(shaped.expenseRequestDraft).toBeNull();
    expect(shaped.vendorInvoiceDraft).toBeNull();
    expect(shaped.workflowRequestDraft).toBeNull();
    expect(shaped.toolTrace).toEqual([]);
    expect(shaped.researchTrace).toEqual([]);
    expect(shaped.activeEntities).toEqual([]);
  });

  it('tolerates a null envelope (defensive)', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(null, BASE_ARGS);
    expect(shaped.status).toBe('completed');
    expect(shaped.envelope.message.text).toMatch(/not able to form a clear answer/i);
    expect(shaped.cards).toEqual([]);
    expect(shaped.taskActions).toEqual([]);
    expect(shaped.sourceCitations).toEqual([]);
  });

  it('threads message.blocks through to the shape, re-bounded on ingest', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        message: {
          text: 'Here is a typed-block answer.',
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
          blocks: [
            { kind: 'prose', markdown: 'Intro prose.' },
            { kind: 'metric', label: 'Donors', value: '1,000' },
          ],
        },
      }),
      BASE_ARGS,
    );
    expect(Array.isArray(shaped.blocks)).toBe(true);
    expect(shaped.blocks).toHaveLength(2);
    expect(shaped.blocks[0].kind).toBe('prose');
    expect(shaped.blocks[1].kind).toBe('metric');
  });

  it('drops a malformed block on ingest (defense-in-depth re-bounding)', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        message: {
          text: 'Mixed blocks.',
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
          // A prose block with empty markdown is structurally unusable.
          blocks: [
            { kind: 'prose', markdown: 'kept' },
            { kind: 'prose', markdown: '   ' },
          ],
        },
      }),
      BASE_ARGS,
    );
    expect(shaped.blocks).toHaveLength(1);
    expect(shaped.blocks[0].kind).toBe('prose');
  });

  it('yields an empty blocks list when the envelope carries no blocks (parity path)', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({}), BASE_ARGS);
    expect(shaped.blocks).toEqual([]);
  });

  /**
   * Before this, the mapper read `evidence.citations` and never `evidence.verdict`,
   * so a completed turn that asserted three claims and cited none arrived at the
   * UI looking exactly like one that cited all three.
   */
  it('threads message.evidence.verdict through to the shape', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        message: {
          text: 'We run three programs.',
          reasoningSummary: null,
          evidence: {
            citations: [{ kind: 'program', programId: 'prog-9' }],
            verdict: {
              enforced: true,
              ok: true,
              reason: null,
              factualClaimCount: 2,
              citedClaimCount: 2,
              valueFidelity: {
                enforced: true,
                resolved: true,
                ok: true,
                claims: [],
                divergentClaimKeys: [],
              },
            },
          },
        },
      }),
      BASE_ARGS,
    );
    expect(shaped.evidenceVerdict).toEqual({
      enforced: true,
      ok: true,
      reason: null,
      factualClaimCount: 2,
      citedClaimCount: 2,
      valueFidelity: { enforced: true, resolved: true, ok: true, divergentClaimKeys: [] },
    });
  });

  it('carries the value-divergence signal that never used to reach the UI', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        message: {
          text: 'You raised $412,000 this year.',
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
                enforced: true,
                resolved: true,
                // A read-only money answer FLAGS rather than blocks, so `ok`
                // stays true and the keys are the only trace of the divergence.
                ok: true,
                claims: [],
                divergentClaimKeys: ['revenue_total'],
              },
            },
          },
        },
      }),
      BASE_ARGS,
    );
    expect(shaped.evidenceVerdict?.valueFidelity.divergentClaimKeys).toEqual(['revenue_total']);
  });

  it('carries a missing verdict as null rather than a fabricated pass', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(null, BASE_ARGS);
    expect(shaped.evidenceVerdict).toBeNull();
  });

  it('attaches clickable onboarding navigation buttons on capability and getting-started turns', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({ status: 'completed' }), {
      nonprofitId: 'np-1',
      prompt: 'hey phil what can you help me with',
    });
    expect(shaped.uiActions.map((a) => a.label)).toEqual([
      'Import Donors CSV',
      'Connect QuickBooks or Bank',
      'Map Funds & Books',
      'Add Grants & Award Letters',
      'Import Programs',
    ]);
    expect(
      shaped.uiActions.every(
        (a) => a.type === 'navigate_mode' && a.gate.availability === 'available',
      ),
    ).toBe(true);
    expect(shaped.envelope.uiActions).toEqual(shaped.uiActions);
  });

  it('does not attach static navigation buttons to active onboarding requests', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({ status: 'completed' }), {
      nonprofitId: 'np-1',
      prompt: 'can you help me onboard!',
    });
    expect(shaped.uiActions).toEqual([]);
  });

  it('maps artifacts.followUps into seed_followup uiActions capped at 3 and deduped', () => {
    const longLabel = 'x'.repeat(121);
    const shaped = mapPhilEnvelopeToTacticalShape(
      {
        ...envelope({ status: 'completed' }),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          followUps: [
            '  Show restricted funds  ',
            '',
            'show restricted funds',
            longLabel,
            'Review upcoming grant deadlines',
            'Draft board summary',
            'Fourth follow-up should be dropped',
          ],
        },
      },
      BASE_ARGS,
    );

    expect(shaped.uiActions).toHaveLength(3);
    expect(shaped.uiActions).toEqual([
      {
        type: 'seed_followup',
        label: 'Show restricted funds',
        prompt: 'Show restricted funds',
        submit: false,
        gate: {
          activityKey: 'phil.chat',
          availability: 'available',
          reasonCode: 'ok',
          reasonText: '',
          upgradePath: null,
          requestAccessHint: null,
        },
      },
      {
        type: 'seed_followup',
        label: 'Review upcoming grant deadlines',
        prompt: 'Review upcoming grant deadlines',
        submit: false,
        gate: {
          activityKey: 'phil.chat',
          availability: 'available',
          reasonCode: 'ok',
          reasonText: '',
          upgradePath: null,
          requestAccessHint: null,
        },
      },
      {
        type: 'seed_followup',
        label: 'Draft board summary',
        prompt: 'Draft board summary',
        submit: false,
        gate: {
          activityKey: 'phil.chat',
          availability: 'available',
          reasonCode: 'ok',
          reasonText: '',
          upgradePath: null,
          requestAccessHint: null,
        },
      },
    ]);
    expect(shaped.envelope.uiActions).toEqual(shaped.uiActions);
  });

  it('dedupes artifacts.followUps against existing onboarding uiActions by normalized label', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(
      {
        ...envelope({ status: 'completed' }),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          followUps: ['import donors csv', 'Check runway'],
        },
      },
      {
        nonprofitId: 'np-1',
        prompt: 'what can you do',
      },
    );

    const followUps = shaped.uiActions.filter((action) => action.type === 'seed_followup');
    expect(followUps.map((action) => action.label)).toEqual(['Check runway']);
  });

  it('omits follow-up uiActions on abstained or non-completed turns and when empty', () => {
    const abstained = mapPhilEnvelopeToTacticalShape(
      {
        ...envelope({ status: 'abstained' }),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          followUps: ['Try something else'],
        },
      },
      BASE_ARGS,
    );
    expect(abstained.uiActions).toEqual([]);

    const empty = mapPhilEnvelopeToTacticalShape(
      {
        ...envelope({ status: 'completed' }),
        artifacts: {
          taskActions: [],
          draftAction: null,
          cards: [],
          followUps: ['   '],
        },
      },
      BASE_ARGS,
    );
    expect(empty.uiActions).toEqual([]);
  });

  it('passes ask-first v2 question fields and the creation draft through untouched', () => {
    const questions = [
      {
        header: 'Start',
        question: 'What time should it start?',
        options: [{ label: '10:00 AM brunch' }, { label: '7:00 PM dinner' }],
        recommended: 0,
        why: 'Your last two donor events started at 10 AM.',
        fieldKey: 'start',
      },
    ];
    const creationDraft = {
      capability: 'event-create',
      title: 'Donor Appreciation Brunch',
      fields: [{ key: 'start', label: 'Start time', state: 'empty' as const }],
    };
    const shaped = mapPhilEnvelopeToTacticalShape(
      envelope({
        status: 'clarify',
        artifacts: { taskActions: [], draftAction: null, cards: [], questions, creationDraft },
      }),
      BASE_ARGS,
    );
    expect(shaped.clarifyQuestions).toEqual(questions);
    expect(shaped.creationDraft).toEqual(creationDraft);
  });

  it('carries no creation draft on a turn without one', () => {
    const shaped = mapPhilEnvelopeToTacticalShape(envelope({}), BASE_ARGS);
    expect(shaped.creationDraft).toBeNull();
  });
});
