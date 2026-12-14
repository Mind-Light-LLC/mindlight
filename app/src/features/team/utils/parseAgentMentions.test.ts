import { describe, it, expect } from 'vitest';
import { parseAgentMentions, mentionsPhil } from './parseAgentMentions';

describe('parseAgentMentions', () => {
  it('detects @phil mentions case-insensitively', () => {
    expect(parseAgentMentions('@phil whats up')).toEqual(['phil']);
    expect(parseAgentMentions('Hey @Phil can you help?')).toEqual(['phil']);
    expect(mentionsPhil('@phil team status')).toBe(true);
  });

  it('returns empty when no agent mentions', () => {
    expect(parseAgentMentions('hello team')).toEqual([]);
    expect(mentionsPhil('hello team')).toBe(false);
  });
});
