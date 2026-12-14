import { describe, expect, it } from 'vitest';
import {
  buildQuotedReplyRef,
  buildReplyTurnPayload,
  formatChannelLabel,
  formatMessageTimestamp,
} from './messageThreading';

describe('formatMessageTimestamp', () => {
  it('formats recent, minute-ago, and older messages with exact shortTime and fullTooltip', () => {
    const now = new Date('2026-12-11T05:56:00Z'); // 9:56 PM PST

    const justNow = formatMessageTimestamp('2026-12-11T05:55:45Z', now, 'America/Los_Angeles');
    expect(justNow.relativeLabel).toBe('Just now');
    expect(justNow.shortTime).toBe('9:55 PM');
    expect(justNow.fullTooltip).toContain('9:55 PM');

    const fiveMinAgo = formatMessageTimestamp('2026-12-11T05:51:00Z', now, 'America/Los_Angeles');
    expect(fiveMinAgo.relativeLabel).toBe('5m ago');
    expect(fiveMinAgo.shortTime).toBe('9:51 PM');
  });
});

describe('quoted reply threading', () => {
  it('builds a quoted reply ref for both user messages and Phil messages', () => {
    const userRef = buildQuotedReplyRef({
      id: 'msg-user-1',
      sender: 'user',
      text: 'Can you draft the Q3 Youth Program report?',
      createdAtIso: '2026-12-11T05:50:00Z',
      channel: 'sms',
    });
    expect(userRef.authorLabel).toBe('You');
    expect(userRef.channel).toBe('sms');

    const philRef = buildQuotedReplyRef({
      id: 'msg-phil-2',
      sender: 'phil',
      text: 'I drafted the Q3 Youth Program report with 3 verified milestones.',
      createdAtIso: '2026-12-11T05:51:00Z',
      channel: 'web',
    });
    expect(philRef.authorLabel).toBe('Phil');

    const payload = buildReplyTurnPayload(philRef, 'Add the $12,000 tutoring spend line.');
    expect(payload.replyToMessageId).toBe('msg-phil-2');
    expect(payload.promptWithGrounding).toContain('[Replying to Phil');
    expect(payload.promptWithGrounding).toContain('Add the $12,000 tutoring spend line.');
  });

  it('formats channel badges clearly', () => {
    expect(formatChannelLabel('sms')).toBe('SMS');
    expect(formatChannelLabel('workspace_relay')).toBe('Shared Workspace');
    expect(formatChannelLabel('web')).toBe('Web');
  });
});
