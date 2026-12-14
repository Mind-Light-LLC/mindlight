import { describe, expect, it } from 'vitest';
import { isQuestionShaped } from './isQuestionShaped';

describe('isQuestionShaped', () => {
  it('returns false for empty or basic keyword queries', () => {
    expect(isQuestionShaped('')).toBe(false);
    expect(isQuestionShaped('ASPCA')).toBe(false);
    expect(isQuestionShaped('education in Detroit')).toBe(false);
  });

  it('returns true for traditional questions', () => {
    expect(isQuestionShaped('what nonprofits help vets?')).toBe(true);
    expect(isQuestionShaped('tell me about animal shelters')).toBe(true);
    expect(isQuestionShaped('find me food banks near Boston')).toBe(true);
  });

  it('returns true for quantity-prefixed queries', () => {
    expect(isQuestionShaped('5 nonprofits doing ocean cleanup')).toBe(true);
    expect(isQuestionShaped('10 orgs near Chicago')).toBe(true);
    expect(isQuestionShaped('five charities in New York')).toBe(true);
  });

  it('returns true for volunteer-focused queries', () => {
    expect(isQuestionShaped('volunteer opportunities')).toBe(true);
    expect(isQuestionShaped('volunteering in Seattle')).toBe(true);
    expect(isQuestionShaped('how can I volunteer')).toBe(true);
  });

  it('returns true for event-focused queries', () => {
    expect(isQuestionShaped('events near Detroit')).toBe(true);
    expect(isQuestionShaped('charity events')).toBe(true);
    expect(isQuestionShaped('happenings in Boston')).toBe(true);
  });
});

describe('isQuestionShaped: the phrasings that silently did nothing', () => {
  // 2026-08-13: the founder searched this on the live map and got the bare substring
  // filter, because the leader match required "who " with a trailing space.
  it('accepts dropped and typographic apostrophes', () => {
    expect(isQuestionShaped('whos helping for the earthquake in columbia')).toBe(true);
    expect(isQuestionShaped("who's helping for the earthquake in colombia")).toBe(true);
    expect(isQuestionShaped('who’s helping in colombia')).toBe(true);
    expect(isQuestionShaped('whats happening in colombia')).toBe(true);
  });

  it('accepts a crisis ask with no wh-leader at all', () => {
    // The server gate accepts these. A narrower client gate makes them unanswerable
    // regardless of what the backend can do.
    expect(isQuestionShaped('orgs helping earthquake victims colombia')).toBe(true);
    expect(isQuestionShaped('donate to flood relief in pakistan')).toBe(true);
    expect(isQuestionShaped('groups responding to the wildfire')).toBe(true);
  });

  it('still leaves ordinary keyword search on the client-side filter', () => {
    // The discovery-map rule: keyword search must not route through Phil.
    expect(isQuestionShaped('ASPCA')).toBe(false);
    expect(isQuestionShaped('education in Detroit')).toBe(false);
    expect(isQuestionShaped('food banks boston')).toBe(false);
    expect(isQuestionShaped('wildfire documentary archive')).toBe(false);
    expect(isQuestionShaped('whole foods')).toBe(false);
  });
});
