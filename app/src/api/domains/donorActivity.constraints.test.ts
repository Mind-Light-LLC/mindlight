import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Pins the two `nonprofit_member_tasks` CHECK constraints that
 * `donorActivity.ts` writes against.
 *
 * Why this test exists rather than a comment. Both writes in that module were
 * unsatisfiable from the day the donor follow-up feature shipped: it wrote
 * `source: 'donor_followup'` against a CHECK admitting only `'teammate'`, and
 * `status: 'completed'` against a CHECK admitting `open | in_progress | done |
 * cancelled`. Every call failed with SQLSTATE 23514, so creating a donor
 * follow-up and marking one complete were both dead.
 *
 * Nothing caught it for a month. The constraint is only reachable at INSERT
 * time; prod holds zero rows in this table, so no gate and no unit test ever
 * exercised the path, and the module's own tests asserted on `'completed'` — a
 * value the database can never hold — which made the bug look tested.
 *
 * This reads the migration text rather than the live database on purpose: it has
 * to fail in a cloud checkout and on a machine with no credential, which a live
 * probe cannot do. The live constraint was introspected by hand on 2026-09-03;
 * this asserts the repo still agrees with what was verified there, and that the
 * writer never drifts off the vocabulary again.
 */

const repoRoot = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(repoRoot, p), 'utf8');

const WRITER = 'src/api/domains/donorActivity.ts';
const WIDEN_MIGRATION =
  'supabase/migrations/20260903154916_widen_member_task_source_for_donor_followups.sql';

/** The full status vocabulary, from the table's creating migration. */
const LEGAL_STATUSES = ['open', 'in_progress', 'done', 'cancelled'];

describe('donorActivity writes stay inside the member-task CHECK constraints', () => {
  it('never writes a status the constraint rejects', () => {
    const source = read(WRITER);
    const written = [...source.matchAll(/status:\s*'([a-z_]+)'/g)].map((m) => m[1]);

    expect(written.length).toBeGreaterThan(0);
    for (const status of written) {
      expect(LEGAL_STATUSES, `donorActivity writes status '${status}'`).toContain(status);
    }
  });

  it("never writes 'completed', which is the exact value that was broken", () => {
    expect(read(WRITER)).not.toMatch(/status:\s*'completed'/);
  });

  it('only writes a source the widening migration actually admits', () => {
    const migration = read(WIDEN_MIGRATION);

    // The vocabulary the migration installs, read out of the CHECK itself so a
    // later narrowing of the constraint fails this test rather than prod.
    const check = migration.match(/check\s*\(source in \(([^)]+)\)\)/i);
    expect(check, 'the widening migration must declare a source CHECK').not.toBeNull();
    const admitted = [...check![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

    expect(admitted).toContain('teammate');
    expect(admitted).toContain('donor_followup');

    const written = [...read(WRITER).matchAll(/source:\s*'([a-z_]+)'/g)].map((m) => m[1]);
    expect(written.length).toBeGreaterThan(0);
    for (const source of written) {
      expect(admitted, `donorActivity writes source '${source}'`).toContain(source);
    }
  });

  it('keeps the widening additive, so the existing value stays legal', () => {
    const migration = read(WIDEN_MIGRATION);
    expect(migration).toMatch(/drop constraint if exists nonprofit_member_tasks_source_check/i);
    expect(migration).not.toMatch(/\bdrop column\b|\bdelete from\b|\btruncate\b/i);
  });
});
