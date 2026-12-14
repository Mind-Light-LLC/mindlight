import { describe, expect, it } from 'vitest';
import {
  conversationTitleLooksLikePromptLeak,
  sanitizeAiConversationTitle,
} from './sanitizeAiConversationTitle';

describe('sanitizeAiConversationTitle', () => {
  it('returns the last clean title line when the model rambles', () => {
    const raw = `User Message: ideas please
* "Nonprofit Program Ideas" (3 words) - Good.
Nonprofit Program Ideas`;
    expect(sanitizeAiConversationTitle(raw)).toBe('Nonprofit Program Ideas');
  });

  it('passes through a normal single-line title', () => {
    expect(sanitizeAiConversationTitle('Summer fundraising brainstorm')).toBe(
      'Summer fundraising brainstorm',
    );
  });

  it('strips Gemini deliberation prefixes on a single line', () => {
    expect(
      sanitizeAiConversationTitle('Final choice: Developing a proper fundraising campaign'),
    ).toBe('Developing a proper fundraising campaign');
  });

  it('returns null when only junk lines', () => {
    expect(sanitizeAiConversationTitle('* one\n* two\n- three')).toBeNull();
  });
});

describe('conversationTitleLooksLikePromptLeak', () => {
  it('flags long scaffold blobs', () => {
    const blob = `User Message: x\nAssistant Response: y\n${'more lines of filler\n'.repeat(12)}`;
    expect(conversationTitleLooksLikePromptLeak(blob)).toBe(true);
  });

  it('does not flag short titles', () => {
    expect(conversationTitleLooksLikePromptLeak('Grant planning')).toBe(false);
  });
});
