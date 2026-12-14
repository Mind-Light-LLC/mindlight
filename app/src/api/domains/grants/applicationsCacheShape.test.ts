import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPLICATIONS_ENRICHED_SELECT } from './grantsApi';

/**
 * One cache key, one row shape.
 *
 * `queryKeys.grants.applications` has three producers and one demanding
 * consumer. React Query fills a key from whichever producer resolves first and
 * every consumer then trusts it for the full `staleTime`, so a producer that
 * selects fewer columns is not a smaller payload, it is a different row.
 *
 * That is not hypothetical. Until 2026-08-20 the dashboard v2 prefetch selected
 * `id, status, amount_requested, created_at, campaign_id` into this key and
 * always won the race, so every card on the Grants board rendered "Untitled
 * application / No deadline / Funder not specified / No questions yet" while the
 * rows behind them had a funder, a deadline and a part-written answer set.
 * Nothing failed: the query returned 200, the board rendered, the data was fine.
 *
 * A runtime test cannot catch the next one, because each producer is correct in
 * isolation. The invariant is textual and it is checked here as text: nobody
 * writing to this key may hand-write a select.
 */

const ROOT = resolve(__dirname, '../../../..');

/** Every file that writes rows into `queryKeys.grants.applications`. */
const PRODUCERS = [
  'src/api/domains/grants/grantsApi.ts',
  'src/api/domains/campaigns.ts',
  'src/features/dashboard/v2/hooks/useDashboardData.ts',
  'src/features/grants/workspace-v2/hooks/usePortfolioData.ts',
];

const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('queryKeys.grants.applications row shape', () => {
  it('the shared select still carries the columns the board renders', () => {
    for (const column of ['funder_name', 'title', 'deadline', 'grant_opportunity']) {
      expect(APPLICATIONS_ENRICHED_SELECT).toContain(column);
    }
    // `*` is what carries writing_progress, question_answers and notes.
    expect(APPLICATIONS_ENRICHED_SELECT.startsWith('*')).toBe(true);
  });

  it('no producer hand-writes a narrower select for the applications table', () => {
    // The exact projection that poisoned the key, and the shape of any retry.
    const handWritten =
      /\.select\(\s*['"`]\s*id\s*,\s*status\s*,\s*amount_requested[^'"`]*['"`]\s*\)/;
    for (const file of PRODUCERS) {
      expect(handWritten.test(read(file)), `${file} hand-writes an applications select`).toBe(
        false,
      );
    }
  });

  it('the two api-layer producers reference the shared constant by name', () => {
    for (const file of ['src/api/domains/grants/grantsApi.ts', 'src/api/domains/campaigns.ts']) {
      expect(read(file)).toContain('APPLICATIONS_ENRICHED_SELECT');
    }
  });

  it('the dashboard prefetch goes through the enriched reader, not a raw query', () => {
    const source = read('src/features/dashboard/v2/hooks/useDashboardData.ts');
    expect(source).toContain('listApplicationsEnriched');
  });
});
