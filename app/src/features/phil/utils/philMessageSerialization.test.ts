import { describe, expect, it } from 'vitest';
import {
  hydratePhilMessageFromStorage,
  serializePhilMessageForStorage,
} from './philMessageSerialization';

const thinkingStep = {
  toolInvocationId: 'inv-1',
  toolName: 'list_open_grants',
  label: 'checking your grants',
  status: 'done' as const,
  durationMs: 120,
  ok: true,
  toolClass: 'read' as const,
};

describe('serializePhilMessageForStorage', () => {
  it('preserves a truthful Phil turn status', () => {
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'I need more workspace evidence.',
      philStatus: 'abstained',
    });

    expect(serialized.philStatus).toBe('abstained');
  });

  it('drops an invalid Phil turn status', () => {
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Done.',
      philStatus: 'success',
    });

    expect(serialized.philStatus).toBeNull();
  });

  it('round-trips the thinking log onto a rehydrated message', () => {
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Two open grants.',
      thinkingLog: [thinkingStep],
    });
    const hydrated = hydratePhilMessageFromStorage(serialized);

    expect(serialized.thinkingLog).toEqual([thinkingStep]);
    expect(hydrated.thinkingLog).toEqual([thinkingStep]);
  });

  it('round-trips the activity trail and stores [] when the turn had none', () => {
    const trail = [
      { kind: 'phase', seq: 1, phase: 'reading', label: 'Reading your Donors', surface: 'Donors' },
      {
        kind: 'gate',
        seq: 2,
        action: 'grant_draft',
        status: 'ready_for_review',
        summary: 'Ready for your review.',
        reasons: [],
      },
    ];
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Drafted.',
      activityTrail: trail,
    });
    const hydrated = hydratePhilMessageFromStorage(serialized);

    expect(serialized.activityTrail).toEqual(trail);
    expect(hydrated.activityTrail).toEqual(trail);
    expect(
      serializePhilMessageForStorage({ role: 'assistant', content: 'Plain.' }).activityTrail,
    ).toEqual([]);
  });

  it('round-trips cards, blocks, draftAction, and taskActions', () => {
    const cards = [{ id: 'card-1', kind: 'draft', title: 'Thank-you' }];
    const blocks = [{ kind: 'text', text: 'Review this draft.' }];
    const draftAction = { kind: 'grant_submit', applicationId: 'app-1' };
    const taskActions = [{ kind: 'navigate', target: 'grants' }];

    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Staged.',
      cards,
      blocks,
      draftAction,
      taskActions,
    });
    const hydrated = hydratePhilMessageFromStorage(serialized);

    expect(serialized.cards).toEqual(cards);
    expect(serialized.blocks).toEqual(blocks);
    expect(serialized.draftAction).toEqual(draftAction);
    expect(serialized.taskActions).toEqual(taskActions);
    expect(hydrated.cards).toEqual(cards);
    expect(hydrated.blocks).toEqual(blocks);
    expect(hydrated.draftAction).toEqual(draftAction);
    expect(hydrated.taskActions).toEqual(taskActions);
  });

  it('does not persist in-flight liveToolSteps', () => {
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Working.',
      liveToolSteps: [thinkingStep],
      thinkingLog: [thinkingStep],
    });

    expect('liveToolSteps' in serialized).toBe(false);
    expect(serialized.thinkingLog).toEqual([thinkingStep]);
  });

  it('bounds an oversized thinking log to 48 steps', () => {
    const thinkingLog = Array.from({ length: 60 }, (_, index) => ({
      ...thinkingStep,
      toolInvocationId: `inv-${index}`,
    }));
    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Long run.',
      thinkingLog,
    });

    expect(serialized.thinkingLog).toHaveLength(48);
    expect(serialized.thinkingLog[0]).toMatchObject({ toolInvocationId: 'inv-0' });
    expect(serialized.thinkingLog[47]).toMatchObject({ toolInvocationId: 'inv-47' });
  });

  it('drops a non-JSON artifact without throwing', () => {
    const circular: Record<string, unknown> = { kind: 'draft' };
    circular.self = circular;

    expect(() =>
      serializePhilMessageForStorage({
        role: 'assistant',
        content: 'Ok.',
        draftAction: circular,
        thinkingLog: [thinkingStep],
      }),
    ).not.toThrow();

    const serialized = serializePhilMessageForStorage({
      role: 'assistant',
      content: 'Ok.',
      draftAction: circular,
      thinkingLog: [thinkingStep],
    });
    expect(serialized.draftAction).toBeNull();
    expect(serialized.thinkingLog).toEqual([thinkingStep]);
  });
});
