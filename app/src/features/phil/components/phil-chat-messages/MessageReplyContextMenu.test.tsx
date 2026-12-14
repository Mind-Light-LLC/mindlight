import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MessageReplyContextMenu } from './MessageReplyContextMenu';

describe('MessageReplyContextMenu', () => {
  it('shows exact timestamp and triggers quoted reply on a user message', () => {
    const onReply = vi.fn();
    const onClose = vi.fn();

    render(
      <MessageReplyContextMenu
        message={{
          id: 'u-1',
          sender: 'user',
          text: 'Log $500 check from Sarah',
          createdAtIso: '2026-12-11T05:56:00Z',
          channel: 'sms',
        }}
        position={{ x: 100, y: 120 }}
        onReply={onReply}
        onClose={onClose}
        timeZone="America/Los_Angeles"
      />,
    );

    expect(screen.getByText('You · SMS')).toBeTruthy();
    expect(screen.getByTestId('message-context-timestamp').textContent).toContain('9:56 PM');

    fireEvent.click(screen.getByRole('menuitem', { name: /Reply to message/i }));
    expect(onReply).toHaveBeenCalledWith(
      expect.objectContaining({
        messageId: 'u-1',
        sender: 'user',
        excerpt: 'Log $500 check from Sarah',
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('supports replying to a Phil message and copying text', () => {
    const onReply = vi.fn();
    const onCopy = vi.fn();
    const onClose = vi.fn();

    render(
      <MessageReplyContextMenu
        message={{
          id: 'p-1',
          sender: 'phil',
          text: 'Staged the $500 gift for your verification.',
          createdAtIso: '2026-12-11T05:57:00Z',
          channel: 'web',
        }}
        position={{ x: 140, y: 160 }}
        onReply={onReply}
        onCopy={onCopy}
        onClose={onClose}
        timeZone="America/Los_Angeles"
      />,
    );

    expect(screen.getByText('Phil · Web')).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: /Copy text/i }));
    expect(onCopy).toHaveBeenCalledWith('Staged the $500 gift for your verification.');
    expect(onClose).toHaveBeenCalled();
  });
});
