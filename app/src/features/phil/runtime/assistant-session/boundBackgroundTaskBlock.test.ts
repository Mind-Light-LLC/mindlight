import { describe, expect, it } from 'vitest';
import type { PhilBackgroundTaskBlock } from '@/types/philEnvelope';
import {
  BACKGROUND_TASK_CAPS_CLIENT as CAPS,
  boundBackgroundTaskBlockClient,
} from './boundBackgroundTaskBlock';

const VALID: PhilBackgroundTaskBlock = {
  kind: 'background_task',
  title: 'Draft three grant reports',
  taskKind: 'grant_reports',
  steps: ['Read the awards', 'Draft each report'],
  estimatedMinutes: 20,
  notifyChannels: ['inbox', 'sms'],
};

const wire = (over: Record<string, unknown>) =>
  ({ ...VALID, ...over }) as unknown as PhilBackgroundTaskBlock;

describe('boundBackgroundTaskBlockClient', () => {
  it('passes a valid card through unchanged in shape', () => {
    expect(boundBackgroundTaskBlockClient(VALID, 8)).toEqual(VALID);
  });

  it('drops a card the task table would refuse', () => {
    expect(boundBackgroundTaskBlockClient(wire({ title: '   ' }), 8)).toBeNull();
    expect(boundBackgroundTaskBlockClient(wire({ taskKind: 'Grant Reports' }), 8)).toBeNull();
    expect(boundBackgroundTaskBlockClient(wire({ taskKind: '9lives' }), 8)).toBeNull();
    expect(boundBackgroundTaskBlockClient(wire({ taskKind: 7 }), 8)).toBeNull();
    expect(boundBackgroundTaskBlockClient(wire({ steps: 'read' }), 8)).toBeNull();
    expect(
      boundBackgroundTaskBlockClient(wire({ steps: [' ', null, { label: 'old shape' }] }), 8),
    ).toBeNull();
  });

  it('clamps the long and the out of range', () => {
    const out = boundBackgroundTaskBlockClient(
      wire({
        title: 'x'.repeat(CAPS.titleMax + 5),
        steps: Array.from({ length: 20 }, () => 's'.repeat(CAPS.stepLabelMax + 5)),
        instructions: 'i'.repeat(CAPS.instructionsMax + 5),
        allowedActions: Array.from({ length: 50 }, () => 'a'.repeat(CAPS.allowedActionMax + 5)),
        estimatedMinutes: 5000,
        taskId: 't'.repeat(CAPS.taskIdMax + 5),
      }),
      8,
    );
    expect(out?.title).toHaveLength(CAPS.titleMax);
    expect(out?.steps).toHaveLength(CAPS.stepsMax);
    expect(out?.steps[0]).toHaveLength(CAPS.stepLabelMax);
    expect(out?.instructions).toHaveLength(CAPS.instructionsMax);
    expect(out?.allowedActions).toHaveLength(CAPS.allowedActionsMax);
    expect(out?.allowedActions?.[0]).toHaveLength(CAPS.allowedActionMax);
    expect(out?.estimatedMinutes).toBe(CAPS.estimatedMinutesMax);
    expect(out?.taskId).toHaveLength(CAPS.taskIdMax);
  });

  it('reads an unusable estimate as unknown and rounds a usable one', () => {
    expect(
      boundBackgroundTaskBlockClient(wire({ estimatedMinutes: 'soon' }), 8)?.estimatedMinutes,
    ).toBe(0);
    expect(
      boundBackgroundTaskBlockClient(wire({ estimatedMinutes: 0.4 }), 8)?.estimatedMinutes,
    ).toBe(0);
    expect(
      boundBackgroundTaskBlockClient(wire({ estimatedMinutes: 12.6 }), 8)?.estimatedMinutes,
    ).toBe(13);
  });

  it('always alerts the Inbox and keeps only known channels', () => {
    const out = boundBackgroundTaskBlockClient(
      wire({ notifyChannels: ['text', 'sms', 'email', 'email'] }),
      8,
    );
    expect(out?.notifyChannels).toEqual(['inbox', 'sms', 'email']);
    expect(
      boundBackgroundTaskBlockClient(wire({ notifyChannels: null }), 8)?.notifyChannels,
    ).toEqual(['inbox']);
  });

  it('omits empty optional fields and caps citations', () => {
    const out = boundBackgroundTaskBlockClient(
      wire({ instructions: '  ', taskId: '', citations: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }),
      2,
    );
    expect(out).not.toHaveProperty('instructions');
    expect(out).not.toHaveProperty('taskId');
    expect(out).not.toHaveProperty('allowedActions');
    expect(out?.citations).toHaveLength(2);
  });
});
