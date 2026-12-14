import { describe, expect, it } from 'vitest';
import {
  BILLABLE_TOKENS_PER_CONVERSATION,
  conversationsFromTokens,
  formatCapacityDetail,
  formatConversationsRemaining,
  formatPercentRemainingWhole,
  monthlyResetLabel,
  roundConversations,
} from './philCapacityCopy';

describe('rounding reads as an estimate', () => {
  it('keeps small numbers exact, because that is when people count', () => {
    expect(roundConversations(3)).toBe(3);
    expect(roundConversations(19)).toBe(19);
  });

  it('coarsens as the number grows', () => {
    expect(roundConversations(37)).toBe(35);
    expect(roundConversations(237)).toBe(240);
    expect(roundConversations(2_374)).toBe(2_400);
  });

  it('floors rather than rounds up into capacity that is not there', () => {
    // 1.9 conversations of headroom is one conversation, not two.
    expect(roundConversations(1.9)).toBe(1);
    expect(roundConversations(0.4)).toBe(0);
    expect(roundConversations(-5)).toBe(0);
    expect(roundConversations(Number.NaN)).toBe(0);
  });
});

describe('remaining balance', () => {
  it('converts the live tier caps into plausible conversation counts', () => {
    // The four caps in resolve_nonprofit_phil_quota_params, at a full allowance.
    expect(conversationsFromTokens(1_500_000)).toBe(100); // free
    expect(conversationsFromTokens(6_000_000)).toBe(400); // plus
    expect(conversationsFromTokens(12_000_000)).toBe(800); // pro
    expect(conversationsFromTokens(60_000_000)).toBe(4_000); // verified
  });

  it('hedges the estimate in the copy', () => {
    const copy = formatConversationsRemaining({
      tokensRemaining: 3_600_000,
      tokenCap: 6_000_000,
    });
    expect(copy).toBe('About 240 conversations left');
  });

  it('says when it comes back rather than just saying none', () => {
    const copy = formatConversationsRemaining({
      tokensRemaining: 0,
      tokenCap: 6_000_000,
      now: new Date('2026-09-14T10:00:00Z'),
    });
    // "0 left" is a dead end. The date is the actionable half.
    expect(copy).toBe('None left until October 1');
  });

  it('singularises', () => {
    const copy = formatConversationsRemaining({
      tokensRemaining: BILLABLE_TOKENS_PER_CONVERSATION,
      tokenCap: 6_000_000,
    });
    expect(copy).toBe('About 1 conversation left');
  });

  it('returns null with no cap, so the caller keeps its own copy', () => {
    expect(formatConversationsRemaining({ tokensRemaining: 5, tokenCap: 0 })).toBeNull();
    expect(formatConversationsRemaining({ tokensRemaining: 5, tokenCap: null })).toBeNull();
  });
});

describe('the reset date', () => {
  it('is the first of the next month, in UTC', () => {
    expect(monthlyResetLabel(new Date('2026-09-01T16:00:00Z'))).toBe('October 1');
    expect(monthlyResetLabel(new Date('2026-09-30T23:59:00Z'))).toBe('October 1');
  });

  it('rolls the year', () => {
    expect(monthlyResetLabel(new Date('2026-12-15T00:00:00Z'))).toBe('January 1');
  });

  it('follows the CAP clock, not the viewer clock', () => {
    // 8pm on 30 September in Los Angeles is already 1 October in UTC, and the cap is keyed
    // to date_trunc('month', timezone('utc', now())) in claim_agent_credit. So the
    // allowance rolled hours ago and the next reset really is November. Reading the
    // viewer's local date here would print "October 1" and promise a reset that already
    // happened, which is the one thing this label must never do.
    expect(monthlyResetLabel(new Date('2026-09-30T20:00:00-07:00'))).toBe('November 1');
    // Same wall-clock month, still September in UTC: the answer moves.
    expect(monthlyResetLabel(new Date('2026-09-30T12:00:00-07:00'))).toBe('October 1');
  });
});

describe('what has been used is counted, not estimated', () => {
  it('states the recorded turn count plainly', () => {
    expect(formatCapacityDetail({ requestCount: 61, now: new Date('2026-09-01T00:00:00Z') })).toBe(
      'Resets October 1. 61 conversations so far this month.',
    );
  });

  it('has a real empty state', () => {
    expect(formatCapacityDetail({ requestCount: 0, now: new Date('2026-09-01T00:00:00Z') })).toBe(
      'Resets October 1. No conversations with Phil yet this month.',
    );
  });

  it('treats a missing count as none rather than throwing', () => {
    expect(formatCapacityDetail({ requestCount: null })).toContain('No conversations with Phil');
  });
});

describe('percent', () => {
  it('is a whole number, not two decimal places of a derived figure', () => {
    expect(formatPercentRemainingWhole(80)).toBe('80% left');
    expect(formatPercentRemainingWhole(79.6)).toBe('80% left');
  });

  it('clamps rather than rendering a negative allowance', () => {
    expect(formatPercentRemainingWhole(-4)).toBe('0% left');
    expect(formatPercentRemainingWhole(140)).toBe('100% left');
    expect(formatPercentRemainingWhole(null)).toBeNull();
  });
});
