import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LetterRecipient } from '@lib/letters/fillIns';

const { execute } = vi.hoisted(() => ({
  execute:
    vi.fn<
      (
        action: string,
        parameters: unknown,
        nonprofitId: string,
        context: unknown,
      ) => Promise<{ success: boolean; message: string }>
    >(),
}));
vi.mock('@api', () => ({ assistantActions: { execute } }));

import { useLetterSend } from './useLetterSend';

const options = {
  bodyText: 'Dear {{first_name}}, thank you for {{amount}}.',
  defaultSubject: 'Thank you, {{first_name}}',
  nonprofitId: 'np-1',
  conversationId: 'conversation-1',
  userId: 'user-1',
};

const ada: LetterRecipient = { name: 'Ada Lovelace', email: 'ada@example.org', values: {} };

beforeEach(() => {
  execute.mockReset();
  execute.mockResolvedValue({ success: true, message: 'Approval requested' });
});

describe('letter approval preparation', () => {
  it.each([
    ['', 'Body'],
    ['Subject', '   '],
    ['Subject', 'Dear {{nickname}}'],
  ])('refuses a direct queue call for an invalid draft: %s / %s', async (subject, body) => {
    const { result } = renderHook(() =>
      useLetterSend({ ...options, defaultSubject: subject, bodyText: body }),
    );
    act(() => result.current.setOne(ada));
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.error).not.toBe('');
    expect(result.current.queued).toBe('');
  });

  it('refuses unresolved replacement values at the queue boundary', async () => {
    const { result } = renderHook(() => useLetterSend(options));
    act(() => result.current.setOne({ ...ada, values: { amount: '{{program}}' } }));
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.error).toContain('{{program}}');
  });

  it('keeps the organization requirement on the governed action', async () => {
    const { result } = renderHook(() => useLetterSend({ ...options, nonprofitId: undefined }));
    act(() => result.current.setOne(ada));
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).not.toHaveBeenCalled();
    expect(result.current.error).toContain('not attached to an organization');
  });

  it('queues the reviewed personalized copies with normalized deduped addresses', async () => {
    const { result } = renderHook(() => useLetterSend(options));
    act(() => {
      result.current.setMode('many');
      result.current.setPasted(
        'Ada Lovelace <ADA@Example.ORG>\nDuplicate <ada@example.org>\nGrace, grace@example.org',
      );
      result.current.setValue(' ADA@EXAMPLE.ORG ', 'amount', '$250');
    });
    expect(result.current.eligible.map((person) => person.email)).toEqual([
      'ada@example.org',
      'grace@example.org',
    ]);
    const reviewed = result.current.messages;
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).toHaveBeenCalledExactlyOnceWith(
      'mailer-send',
      expect.objectContaining({
        messages: [
          {
            to: 'ada@example.org',
            name: 'Ada Lovelace',
            subject: 'Thank you, Ada',
            body: 'Dear Ada, thank you for $250.',
          },
          {
            to: 'grace@example.org',
            name: 'Grace',
            subject: 'Thank you, Grace',
            body: 'Dear Grace, thank you for your gift.',
          },
        ],
      }),
      'np-1',
      { userId: 'user-1', conversationId: 'conversation-1', assistantKey: 'letter' },
    );
    expect(execute.mock.calls[0][1]).toMatchObject({ messages: reviewed });
    expect(result.current.queued).toMatch(/^Queued for approval:/);
  });

  it('uses normalized identity for review, removal, and the final recipient list', async () => {
    const { result } = renderHook(() => useLetterSend(options));
    act(() => {
      result.current.setMode('many');
      result.current.setPasted('Ada <ADA@example.org>\nGrace <grace@example.org>');
      result.current.toggleRecipient(' GRACE@Example.ORG ');
      result.current.markOpened(' ADA@Example.ORG ');
    });
    expect(result.current.opened).toEqual(new Set(['ada@example.org']));
    expect(result.current.removed).toEqual(new Set(['grace@example.org']));
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).toHaveBeenCalledWith(
      'mailer-send',
      expect.objectContaining({ messages: [expect.objectContaining({ to: 'ada@example.org' })] }),
      'np-1',
      expect.any(Object),
    );
  });

  it('allows only one approval request while an identical queue call is pending', async () => {
    const { result } = renderHook(() => useLetterSend(options));
    act(() => result.current.setOne(ada));
    await act(async () => {
      await Promise.all([result.current.queue(), result.current.queue()]);
    });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('reports API failures honestly and releases the pending request for retry', async () => {
    const { result } = renderHook(() => useLetterSend(options));
    act(() => result.current.setOne(ada));
    execute.mockResolvedValueOnce({ success: false, message: 'Approval unavailable' });
    await act(async () => {
      await result.current.queue();
    });
    expect(result.current.error).toBe('Approval unavailable');
    expect(result.current.queued).toBe('');
    execute.mockRejectedValueOnce(new Error('Offline'));
    await act(async () => {
      await result.current.queue();
    });
    expect(result.current.error).toBe('Could not queue the letter. Try again.');
    expect(result.current.queued).toBe('');
    await act(async () => {
      await result.current.queue();
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(result.current.queued).toMatch(/^Queued for approval:/);
  });
});
