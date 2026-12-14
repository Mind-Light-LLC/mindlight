import { describe, expect, it } from 'vitest';
import { DEADLINES, DRAFT_SOURCES, DRAFT_TEXT, TIMELINE_TODAY } from './grantsData';

describe('Grants example consistency', () => {
  it('keeps chronological unique deadlines and valid dates for keyboard navigation', () => {
    expect(new Set(DEADLINES.map((item) => item.id)).size).toBe(DEADLINES.length);
    const dates = DEADLINES.map((item) => Date.parse(item.date + 'T12:00:00Z'));
    expect(dates.every(Number.isFinite)).toBe(true);
    expect(dates).toEqual([...dates].sort((left, right) => left - right));
    expect(Number.isFinite(Date.parse(TIMELINE_TODAY))).toBe(true);
  });
  it('gives every draft citation one visible example source', () => {
    const citations = [...DRAFT_TEXT.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]));
    expect(new Set(citations)).toEqual(new Set(DRAFT_SOURCES.map((source) => source.id)));
    expect(new Set(DRAFT_SOURCES.map((source) => source.id)).size).toBe(DRAFT_SOURCES.length);
  });
});
