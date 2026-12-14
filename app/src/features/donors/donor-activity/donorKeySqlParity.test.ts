import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { donorKeyForDonation } from './donorKey';

/**
 * The load-bearing test for the derived giving rollups.
 *
 * `public.donor_giving_rollup` (migration 20260823070608) re-implements
 * `donorKeyForDonation` in SQL. The two live in different runtimes, so nothing
 * else can catch them diverging, and when they do a donor's rollup and the
 * notes written about that same donor silently stop joining. That is precisely
 * the failure `donorKey.ts` exists to prevent, so the guard lives beside it
 * rather than beside the view.
 */
const MIGRATION = resolve(
  __dirname,
  '../../../../supabase/migrations/20260823070608_giving_rollups.sql',
);

function sql(): string {
  return readFileSync(MIGRATION, 'utf8');
}

describe('donor_key parity between the SQL view and donorKey.ts', () => {
  it('derives the key from a trimmed, lowercased email first', () => {
    expect(donorKeyForDonation({ donor_email: '  Ada@Example.COM ', donor_name: 'Ada' })).toBe(
      'ada@example.com',
    );
    expect(sql()).toContain('lower(btrim(d.donor_email))');
  });

  it('falls back to a name: prefixed key when there is no email', () => {
    expect(donorKeyForDonation({ donor_email: '   ', donor_name: '  Grace Hopper ' })).toBe(
      'name:grace hopper',
    );
    expect(sql()).toContain("'name:' || lower(btrim(d.donor_name))");
  });

  it("refuses the shared 'unknown' placeholder as an identity", () => {
    expect(donorKeyForDonation({ donor_email: null, donor_name: 'unknown' })).toBe('');
    expect(donorKeyForDonation({ donor_email: null, donor_name: 'UNKNOWN' })).toBe('');
    expect(sql()).toContain("not in ('', 'unknown')");
    // The view must DROP those rows rather than bucket them together: the
    // placeholder is shared by unrelated people.
    expect(sql()).toContain('where g.donor_key is not null');
  });

  it('yields no key at all when there is neither email nor usable name', () => {
    expect(donorKeyForDonation({ donor_email: null, donor_name: null })).toBe('');
  });
});
