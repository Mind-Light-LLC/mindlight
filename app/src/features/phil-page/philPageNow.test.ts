import { describe, expect, it } from 'vitest';
import type { ActivityRow, TurnLabel } from './philPageActivity';
import {
  buildRecentConversations,
  doorLastUsed,
  lastConversationLine,
  summarizeLabels,
} from './philPageNow';

const now = new Date(2026, 10, 13, 21, 0);
const at = (h: number, m: number) => new Date(2026, 10, 13, h, m).toISOString();

const answered: TurnLabel = { kind: 'answered', label: 'Answered', tone: 'done', reason: null };
const waiting: TurnLabel = { kind: 'waiting', label: 'Waiting on you', tone: 'wait', reason: null };
const check: TurnLabel = {
  kind: 'health_check',
  label: 'Automatic check',
  tone: 'off',
  reason: null,
};

const row = (id: string, createdAt: string, over: Partial<ActivityRow> = {}): ActivityRow => ({
  id,
  createdAt,
  who: 'Dana Ruiz',
  door: 'Workspace',
  asked: 'Q',
  question: 'Q',
  reply: null,
  result: answered,
  sessionKey: 'dana|web',
  latencyMs: null,
  citationCount: null,
  ...over,
});

describe('doorLastUsed', () => {
  it('names the newest turn across a door channels, or "No turns yet" once the read answered', () => {
    const usage = {
      kind: 'ready' as const,
      lastByChannel: { sms: at(19, 5), whatsapp: at(20, 40), web: at(20, 12) },
    };
    expect(doorLastUsed('text', usage, now)).toMatch(/^Last used 8:40\sPM$/);
    expect(doorLastUsed('imessage', usage, now)).toBe('No turns yet');
    expect(doorLastUsed('agents', usage, now)).toBe('Last use is not recorded for this door');
  });

  it('never says "No turns yet" before the read answers or for a viewer it hands nothing', () => {
    expect(doorLastUsed('workspace', { kind: 'unavailable' }, now)).toBe('No data yet');
    expect(doorLastUsed('workspace', { kind: 'error' }, now)).toBe('No data yet');
    expect(doorLastUsed('workspace', { kind: 'loading' }, now)).toMatch(/^Checking/);
    expect(doorLastUsed('workspace', { kind: 'restricted' }, now)).toMatch(/owners and admins/i);
  });
});

describe('buildRecentConversations', () => {
  it('groups the last hour by conversation, leaving out older turns and health checks', () => {
    const rows = [
      row('a1', at(20, 52), { result: waiting }),
      row('b1', at(20, 45), { who: 'Lee Park', sessionKey: 'lee|sms', door: 'SMS' }),
      row('a2', at(20, 30)),
      row('c1', at(20, 20), { result: check, sessionKey: 'probe|web' }),
      row('a3', at(19, 40)),
    ];
    const conversations = buildRecentConversations(rows, now);
    expect(conversations.map((c) => [c.who, c.turns, c.openTurnId])).toEqual([
      ['Dana Ruiz', 2, 'a1'],
      ['Lee Park', 1, 'b1'],
    ]);
    expect(conversations[0]?.span).toMatch(/^8:30\sPM to 8:52\sPM$/);
    expect(conversations[0]?.summary).toBe('Answered 1 · Waiting on you 1');
  });

  it('summarizes labels most first', () => {
    const rows = [
      row('1', at(20, 1)),
      row('2', at(20, 2)),
      row('3', at(20, 3), { result: waiting }),
    ];
    expect(summarizeLabels(rows)).toBe('Answered 2 · Waiting on you 1');
  });
});

describe('lastConversationLine', () => {
  it('names the newest real turn, and says nothing with no turn', () => {
    const rows = [row('c', at(20, 50), { result: check }), row('a', at(20, 12))];
    expect(lastConversationLine(rows, now)).toMatch(
      /^ The last conversation was at 8:12\sPM through Workspace\.$/,
    );
    const older = [row('a', new Date(2026, 10, 10, 9, 0).toISOString())];
    expect(lastConversationLine(older, now)).toBe(
      ' The last conversation was on Nov 10 through Workspace.',
    );
    expect(lastConversationLine([], now)).toBe('');
  });
});
