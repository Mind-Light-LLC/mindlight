/**
 * What these tests can and cannot prove.
 *
 * They prove the REQUEST shape: the clamp, the default page size, the keyset
 * cursor, the column list, and the newest-first order. They prove the module is
 * reachable through the `@api` barrel.
 *
 * They do NOT prove that a volunteer cannot read a transcript. Access is
 * decided by the RLS policy in
 * `supabase/migrations/20260903154933_phil_turns_org_admin_read.sql`, on the
 * live database, by a predicate this process never evaluates. A test asserting
 * RLS behaviour without a database asserts the mock, which is exactly the class
 * of artifact `.claude/rules/security-truth.md` exists to reject. The evidence
 * for the policy is `npm run rls:truth -- public.phil_turns` against prod, and
 * it lives in the migration header and the cell report, not here.
 */
import { describe, expect, it } from 'vitest';

import {
  buildPhilTranscriptQueryPlan,
  PHIL_TRANSCRIPT_COLUMNS,
  PHIL_TRANSCRIPT_DEFAULT_LIMIT,
  PHIL_TRANSCRIPT_MAX_LIMIT,
  philTranscriptsApi,
} from './philTranscripts';

describe('buildPhilTranscriptQueryPlan', () => {
  it('defaults to the page size and reads newest first', () => {
    const plan = buildPhilTranscriptQueryPlan({ nonprofitId: 'org-1' });
    expect(plan.limit).toBe(PHIL_TRANSCRIPT_DEFAULT_LIMIT);
    expect(plan.ascending).toBe(false);
    expect(plan.before).toBeNull();
    expect(plan.nonprofitId).toBe('org-1');
  });

  it('clamps the page size to 1..MAX so a caller cannot pull the whole table', () => {
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', limit: 5000 }).limit).toBe(
      PHIL_TRANSCRIPT_MAX_LIMIT,
    );
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', limit: 0 }).limit).toBe(1);
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', limit: -12 }).limit).toBe(1);
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', limit: 12.9 }).limit).toBe(12);
  });

  it('falls back to the default when the page size is not a finite number', () => {
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', limit: Number.NaN }).limit).toBe(
      PHIL_TRANSCRIPT_DEFAULT_LIMIT,
    );
  });

  it('keeps the cursor only when it is a non-empty string', () => {
    expect(
      buildPhilTranscriptQueryPlan({ nonprofitId: 'o', before: '2026-09-03T00:00:00Z' }).before,
    ).toBe('2026-09-03T00:00:00Z');
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', before: '' }).before).toBeNull();
    expect(buildPhilTranscriptQueryPlan({ nonprofitId: 'o', before: null }).before).toBeNull();
  });

  it('selects the transcript columns and never a wildcard', () => {
    const plan = buildPhilTranscriptQueryPlan({ nonprofitId: 'o' });
    expect(plan.columns).toBe(PHIL_TRANSCRIPT_COLUMNS);
    expect(plan.columns).not.toContain('*');
    for (const column of ['id', 'created_at', 'user_id', 'question', 'answer', 'skill', 'model']) {
      expect(plan.columns).toContain(column);
    }
  });
});

describe('philTranscriptsApi', () => {
  it('returns an empty list without touching the network when no org is selected', async () => {
    const result = await philTranscriptsApi.listOrgTranscripts({ nonprofitId: '' });
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });
});
