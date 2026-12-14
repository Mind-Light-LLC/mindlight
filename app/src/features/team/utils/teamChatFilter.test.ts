import { describe, it, expect, beforeEach } from 'vitest';
import {
  messageMatchesChatFilter,
  loadStoredChatFilter,
  storeChatFilter,
  type FilterableChatMessage,
  type TeamChatFilter,
} from './teamChatFilter';

const matchesAcross = (msg: FilterableChatMessage): Record<TeamChatFilter, boolean> => ({
  all: messageMatchesChatFilter(msg, 'all'),
  team: messageMatchesChatFilter(msg, 'team'),
  phil: messageMatchesChatFilter(msg, 'phil'),
  activity: messageMatchesChatFilter(msg, 'activity'),
});

describe('messageMatchesChatFilter', () => {
  it('keeps a plain human message in team only', () => {
    const msg = { content: 'Can someone review the budget?', is_system: false };
    expect(matchesAcross(msg)).toEqual({ all: true, team: true, phil: false, activity: false });
  });

  it('shows a human @phil question in both team and phil lenses', () => {
    const msg = { content: '@phil how many gifts came in this week?', is_system: false };
    expect(matchesAcross(msg)).toEqual({ all: true, team: true, phil: true, activity: false });
  });

  it('classifies a Phil agent reply as phil only', () => {
    const msg = {
      content: 'You received 5 gifts this week.',
      is_system: false,
      message_meta: { agent: 'phil' },
    };
    expect(matchesAcross(msg)).toEqual({ all: true, team: false, phil: true, activity: false });
  });

  it('classifies a typed activity row (gift) as activity only', () => {
    const msg = {
      content: 'New $2,500.00 gift',
      is_system: true,
      message_meta: {
        system: {
          kind: 'donation_received',
          title: 'New $2,500.00 gift',
          entity: { kind: 'donation', label: '$2,500.00' },
        },
      },
    };
    expect(matchesAcross(msg)).toEqual({ all: true, team: false, phil: false, activity: true });
  });

  it('classifies a phil_action system row as phil, not activity', () => {
    const msg = {
      content: 'Phil completed: draft thank-you letters',
      is_system: true,
      message_meta: { system: { kind: 'phil_action', title: 'Phil completed: draft' } },
    };
    expect(matchesAcross(msg)).toEqual({ all: true, team: false, phil: true, activity: false });
  });

  it('classifies the slash-run notice as phil via its content shape', () => {
    const msg = { content: 'Dishant Pujara ran /list_recent_donations', is_system: true };
    expect(matchesAcross(msg)).toEqual({ all: true, team: false, phil: true, activity: false });
  });

  it('keeps plain conversation notices (message removed) in team', () => {
    const msg = { content: 'Dishant Pujara removed a message', is_system: true };
    expect(matchesAcross(msg)).toEqual({ all: true, team: true, phil: false, activity: false });
  });

  it('does not treat a human message about running commands as phil', () => {
    const msg = { content: 'I ran /list_recent_donations earlier', is_system: false };
    expect(matchesAcross(msg)).toEqual({ all: true, team: true, phil: false, activity: false });
  });

  it('tolerates malformed rows without throwing', () => {
    const msg = { content: 42, is_system: 'yes', message_meta: [1, 2, 3] };
    expect(() => matchesAcross(msg)).not.toThrow();
    expect(messageMatchesChatFilter(msg, 'all')).toBe(true);
  });
});

describe('chat filter persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to all when nothing is stored', () => {
    expect(loadStoredChatFilter()).toBe('all');
  });

  it('round-trips a stored filter', () => {
    storeChatFilter('phil');
    expect(loadStoredChatFilter()).toBe('phil');
  });

  it('falls back to all on an unknown stored value', () => {
    window.localStorage.setItem('ml-team-chat-filter', 'bogus');
    expect(loadStoredChatFilter()).toBe('all');
  });
});
