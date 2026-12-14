import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clampCallListLimit,
  DONOR_LIFECYCLE_SEGMENTS,
  summarizeCallList,
  toAmount,
  validSegments,
  type DonorCallListRow,
} from './donorGiving';

const MIGRATION = resolve(
  __dirname,
  '../../../supabase/migrations/20260823070608_giving_rollups.sql',
);

function sql(): string {
  return readFileSync(MIGRATION, 'utf8');
}

describe('the view contract the read path depends on', () => {
  it('emits exactly the five segments the read path filters on', () => {
    // listDonorCallList turns "no filter" into "filter to every segment", which
    // is only equivalent while these two lists agree. If someone adds a sixth
    // segment to the CASE and not to DONOR_LIFECYCLE_SEGMENTS, those donors
    // would silently vanish from every unfiltered call list. That is a data
    // disappearance, not an error, so nothing else would catch it.
    const text = sql();
    const branch = text.slice(text.indexOf('as segment') - 900, text.indexOf('as segment'));
    const emitted = new Set([...branch.matchAll(/then\s+'([a-z]+)'/g)].map((match) => match[1]));
    // The else branch carries no `then`, so it is named explicitly.
    emitted.add('lapsed');
    expect([...emitted].sort()).toEqual([...DONOR_LIFECYCLE_SEGMENTS].sort());
  });

  it('is security_invoker, so it holds no privileges of its own', () => {
    const text = sql();
    const invokerCount = text.match(/with \(security_invoker = true\)/g) ?? [];
    expect(invokerCount).toHaveLength(2);
  });

  it('withholds every grant from anon and PUBLIC rather than narrowing one', () => {
    const text = sql();
    expect(text).toContain('revoke all on public.donor_giving_rollup from public, anon;');
    expect(text).toContain('revoke all on public.donor_call_list      from public, anon;');
    expect(text).not.toMatch(/grant\s+select\s+on[^;]*\banon\b/i);
  });

  it('counts only completed gifts, so a refund can never inflate an ask', () => {
    expect(sql()).toContain("where d.status = 'completed'");
  });

  it('keeps anonymous gifts in the totals and flags them instead', () => {
    const text = sql();
    expect(text).toContain('as has_anonymous_gifts');
    // The filter must not exclude them; anonymity is about public listing.
    expect(text).not.toMatch(/where[^;]*is_anonymous\s*=\s*false/i);
  });
});

function row(over: Partial<DonorCallListRow>): DonorCallListRow {
  return {
    nonprofit_id: 'org-1',
    donor_key: 'a@example.com',
    crm_contact_id: null,
    display_name: 'A',
    email: 'a@example.com',
    first_gift_date: '2024-01-01',
    last_gift_date: '2025-01-01',
    gift_count: 2,
    total_given: 100,
    largest_gift: 60,
    avg_gift: 50,
    last_gift_amount: 40,
    giving_years: 2,
    has_recurring: false,
    has_anonymous_gifts: false,
    days_since_last_gift: 400,
    segment: 'lybunt',
    suggested_ask: 60,
    call_priority: 1,
    ...over,
  };
}

describe('summarizeCallList', () => {
  it('sums money that PostgREST delivered as numeric strings', () => {
    // Postgres `numeric` arrives as a string. Summing it unparsed yields
    // "100200" or NaN, and both have shipped in this repo before.
    const summary = summarizeCallList([
      row({ total_given: '100.50', suggested_ask: '60' }),
      row({ total_given: '200.25', suggested_ask: '75' }),
    ]);
    expect(summary.totalGiven).toBeCloseTo(300.75, 2);
    expect(summary.askTotal).toBe(135);
    expect(summary.donors).toBe(2);
  });

  it('reports segments in a fixed order and omits empty ones', () => {
    const summary = summarizeCallList([
      row({ segment: 'lapsed' }),
      row({ segment: 'new' }),
      row({ segment: 'lybunt' }),
    ]);
    expect(summary.bySegment.map((entry) => entry.segment)).toEqual(['new', 'lybunt', 'lapsed']);
  });

  it('returns zeroes rather than NaN for an empty list', () => {
    expect(summarizeCallList([])).toEqual({
      donors: 0,
      totalGiven: 0,
      askTotal: 0,
      bySegment: [],
    });
  });
});

describe('untrusted input handling', () => {
  it('clamps the page size into range', () => {
    expect(clampCallListLimit(undefined)).toBe(50);
    expect(clampCallListLimit(0)).toBe(1);
    expect(clampCallListLimit(10_000)).toBe(500);
    expect(clampCallListLimit(Number.NaN)).toBe(50);
  });

  it('drops segment names that are not in the closed set', () => {
    expect(validSegments(['lybunt', 'nonsense', 'active'])).toEqual(['lybunt', 'active']);
    expect(validSegments(undefined)).toEqual([]);
    expect(DONOR_LIFECYCLE_SEGMENTS).toHaveLength(5);
  });

  it('never yields NaN from a money column', () => {
    expect(toAmount(null)).toBe(0);
    expect(toAmount('not a number')).toBe(0);
    expect(toAmount('12.34')).toBeCloseTo(12.34, 2);
    expect(toAmount(Number.NaN)).toBe(0);
  });
});
