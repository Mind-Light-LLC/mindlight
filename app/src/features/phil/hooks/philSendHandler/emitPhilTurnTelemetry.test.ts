import { describe, expect, it, vi } from 'vitest';
import { emitPhilTurnTelemetry } from './emitPhilTurnTelemetry';

vi.mock('@lib/monitoring', () => ({
  trackEvent: vi.fn(),
}));

import { trackEvent } from '@lib/monitoring';

describe('emitPhilTurnTelemetry', () => {
  it('emits phil_turn_completed with flags and no raw prompt', () => {
    emitPhilTurnTelemetry({
      userMessage: 'Draft a program outline for youth services',
      modeKey: 'programs',
      nonprofitId: 'np-1',
      assistantRow: {
        taskActions: [{ stepIndex: 0 }],
        intakeForm: { version: 1 },
        campaignDraft: null,
        activeEntities: [],
      },
      responseRuntime: { lamClientValidation: { outcome: 'ok' } },
    });
    expect(trackEvent).toHaveBeenCalledWith(
      'phil_turn_completed',
      expect.objectContaining({
        intent_bucket: 'build',
        mode_key: 'programs',
        nonprofit_id: 'np-1',
        user_prompt_char_len: 'Draft a program outline for youth services'.length,
        has_task_actions: true,
        has_intake: true,
        lam_validation_outcome: 'ok',
      }),
    );
  });
});
