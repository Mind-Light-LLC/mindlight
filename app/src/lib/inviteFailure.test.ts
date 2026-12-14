import { describe, it, expect } from 'vitest';

import { describeInviteFailure } from './inviteFailure';

describe('describeInviteFailure', () => {
  it('says plainly that nothing was sent, and names the address', () => {
    const message = describeInviteFailure(
      'founder@example.org',
      new Error('mail provider refused'),
    );
    expect(message).toContain('founder@example.org');
    expect(message).toContain('NOT sent');
    expect(message).toContain('mail provider refused');
  });

  it('keeps the server message, which carries the actionable reason', () => {
    expect(describeInviteFailure('a@b.org', { message: 'An invitation is already pending' })).toBe(
      'Invitation to a@b.org was NOT sent: An invitation is already pending',
    );
    expect(describeInviteFailure('a@b.org', 'raw string reason')).toContain('raw string reason');
  });

  it('falls back to an unambiguous failure when the error carries no message', () => {
    for (const empty of [null, undefined, {}, new Error(''), '   ']) {
      const message = describeInviteFailure('a@b.org', empty);
      expect(message).toContain('NOT sent');
      expect(message).toContain('no email went out');
      expect(message).not.toMatch(/undefined|null/);
    }
  });
});
