import { describe, it, expect } from 'vitest';
import { relativeTime, buildStorySoFar } from './helpers';

// Pinned clock: fixtures are measured from this instant, never from today.
const NOW = new Date('2026-06-15T12:00:00.000Z');
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86400000).toISOString();

describe('relativeTime', () => {
  it('handles today / yesterday / days / months / years', () => {
    expect(relativeTime(daysAgo(0), NOW)).toBe('today');
    expect(relativeTime(daysAgo(1), NOW)).toBe('yesterday');
    expect(relativeTime(daysAgo(10), NOW)).toBe('10 days ago');
    expect(relativeTime(daysAgo(60), NOW)).toBe('2 months ago');
    expect(relativeTime(daysAgo(400), NOW)).toBe('1 year ago');
  });

  it('degrades gracefully on missing input', () => {
    expect(relativeTime(null)).toBe('an unknown time ago');
    expect(relativeTime(undefined)).toBe('an unknown time ago');
  });
});

describe('buildStorySoFar', () => {
  it('says so plainly when there is no giving history', () => {
    const sentences = buildStorySoFar({ name: 'Pat Doe', giftCount: 0, totalGiven: 0 });
    expect(sentences).toHaveLength(1);
    expect(sentences[0]).toContain('no giving history');
  });

  it('summarizes a multi-year relationship with span, recency, and campaigns', () => {
    const sentences = buildStorySoFar(
      {
        firstName: 'Maria',
        giftCount: 14,
        totalGiven: 4200,
        firstGift: daysAgo(365 * 6),
        lastGift: daysAgo(90),
        campaigns: ['Spring Appeal', 'Fall Gala', 'Giving Tuesday'],
      },
      NOW,
    );
    expect(sentences[0]).toBe('Maria has given 14 times over 6 years, totaling $4,200.');
    expect(sentences[1]).toBe('Their most recent gift was 3 months ago.');
    expect(sentences[2]).toContain('Spring Appeal and Fall Gala');
    expect(sentences[2]).toContain('among other campaigns');
  });
});
