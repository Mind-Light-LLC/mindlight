import { describe, it, expect } from 'vitest';
import {
  PHIL_TYPEWRITER_MAX_MESSAGE_CHARS,
  philAssistantMessageShouldUseTypewriter,
  philMessageShouldUseTypewriter,
} from './philTypewriter';

describe('philTypewriter', () => {
  it('allows typewriter within max length', () => {
    expect(philMessageShouldUseTypewriter('hello')).toBe(true);
    expect(philMessageShouldUseTypewriter('x'.repeat(PHIL_TYPEWRITER_MAX_MESSAGE_CHARS))).toBe(
      true,
    );
  });

  it('disables typewriter when empty or too long', () => {
    expect(philMessageShouldUseTypewriter('')).toBe(false);
    expect(philMessageShouldUseTypewriter(null)).toBe(false);
    expect(philMessageShouldUseTypewriter('x'.repeat(PHIL_TYPEWRITER_MAX_MESSAGE_CHARS + 1))).toBe(
      false,
    );
  });

  it('disables assistant typewriter when structured artifacts are present', () => {
    const base = 'Short reply';
    expect(philAssistantMessageShouldUseTypewriter(base, null)).toBe(true);
    expect(
      philAssistantMessageShouldUseTypewriter(base, {
        taskActions: [{ stepIndex: 0 }],
      }),
    ).toBe(false);
    expect(philAssistantMessageShouldUseTypewriter(base, { intakeForm: { version: 1 } })).toBe(
      false,
    );
    expect(philAssistantMessageShouldUseTypewriter(base, { campaignDraft: { x: 1 } })).toBe(false);
    expect(philAssistantMessageShouldUseTypewriter(base, { activeEntities: [{ id: 'a' }] })).toBe(
      false,
    );
  });
});
