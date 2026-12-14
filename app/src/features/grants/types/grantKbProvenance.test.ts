import { describe, it, expect } from 'vitest';
import { isCurrentKnowledgeRow } from './grantKbProvenance';

describe('isCurrentKnowledgeRow', () => {
  it('treats a missing or null timestamp as current', () => {
    expect(isCurrentKnowledgeRow({})).toBe(true);
    expect(isCurrentKnowledgeRow({ superseded_at: null })).toBe(true);
    expect(isCurrentKnowledgeRow({ superseded_at: '' })).toBe(true);
  });

  it('treats a set timestamp as not current', () => {
    expect(isCurrentKnowledgeRow({ superseded_at: '2026-08-25T07:00:00Z' })).toBe(false);
  });
});
