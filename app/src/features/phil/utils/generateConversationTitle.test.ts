import { describe, expect, it, vi } from 'vitest';
import { resolveConversationTitle } from './generateConversationTitle';
import { buildFallbackConversationTitle } from '../hooks/philSendConversationState';

const NONPROFIT = 'np-1';

describe('resolveConversationTitle', () => {
  it('prefers the AI title and flags it as from the model', async () => {
    const caller = vi.fn().mockResolvedValue({ data: { title: 'Summer Gala Plan' }, error: null });
    const result = await resolveConversationTitle(
      'Help me plan a summer gala',
      NONPROFIT,
      caller,
      'Here is a draft plan for your gala.',
    );
    expect(result).toEqual({ title: 'Summer Gala Plan', fromModel: true });
    expect(caller).toHaveBeenCalledWith(
      NONPROFIT,
      'Help me plan a summer gala',
      'Here is a draft plan for your gala.',
    );
  });

  it('trims the AI title', async () => {
    const caller = vi.fn().mockResolvedValue({ data: { title: '  Grant Report  ' }, error: null });
    const result = await resolveConversationTitle('Draft a grant report', NONPROFIT, caller);
    expect(result.title).toBe('Grant Report');
    expect(result.fromModel).toBe(true);
  });

  it('falls back deterministically when the model returns null', async () => {
    const message = 'Can you help me write a thank-you note to donors';
    const caller = vi.fn().mockResolvedValue({ data: { title: null }, error: null });
    const result = await resolveConversationTitle(
      message,
      NONPROFIT,
      caller,
      'Sure, here is a draft.',
    );
    expect(result).toEqual({
      title: buildFallbackConversationTitle(message, 'Sure, here is a draft.'),
      fromModel: false,
    });
  });

  it('falls back when the caller errors', async () => {
    const message = 'Summarize our latest program outcomes';
    const caller = vi.fn().mockResolvedValue({ data: { title: 'Ignored' }, error: new Error('x') });
    const result = await resolveConversationTitle(message, NONPROFIT, caller);
    expect(result).toEqual({
      title: buildFallbackConversationTitle(message),
      fromModel: false,
    });
  });

  it('falls back when the caller throws', async () => {
    const message = 'Outline a board meeting agenda';
    const caller = vi.fn().mockRejectedValue(new Error('network'));
    const result = await resolveConversationTitle(message, NONPROFIT, caller);
    expect(result.title).toBe(buildFallbackConversationTitle(message));
    expect(result.fromModel).toBe(false);
  });

  it('skips the round-trip when nonprofitId is missing', async () => {
    const message = 'Draft a volunteer recruitment email';
    const caller = vi.fn();
    const result = await resolveConversationTitle(message, null, caller);
    expect(caller).not.toHaveBeenCalled();
    expect(result).toEqual({
      title: buildFallbackConversationTitle(message),
      fromModel: false,
    });
  });

  it('skips the round-trip for empty input', async () => {
    const caller = vi.fn();
    const result = await resolveConversationTitle('   ', NONPROFIT, caller);
    expect(caller).not.toHaveBeenCalled();
    expect(result.fromModel).toBe(false);
  });

  it('maps slash commands in the deterministic fallback', async () => {
    const caller = vi.fn().mockResolvedValue({ data: { title: null }, error: null });
    const result = await resolveConversationTitle(
      '\\analyze_grant_eligibility Audit NOFO guidelines',
      NONPROFIT,
      caller,
    );
    expect(result.fromModel).toBe(false);
    expect(result.title).toContain('Grant NOFO Eligibility');
  });
});
