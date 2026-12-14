import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * Wiring test for the money-table write-policy guard.
 *
 * REPLACES `donationsVerifiedInsertRls.test.ts`, which was a fake-green guard, and the
 * reason it was one is the whole point of this file.
 *
 * That test read `20260704135408_donations_verified_only_rls.sql` off disk with
 * `readFileSync` and asserted the DDL text contained `verification_status = 'fully_verified'`.
 * Its docstring promised it "fails closed if a later edit re-opens the completed-status or
 * unverified-nonprofit hole." It could not. On 2026-08-03,
 * `20260803044000_normalize_permissive_policies.sql` replaced that policy on the live
 * database; the 2026-07-04 file was never touched, so the assertion kept passing for the 8
 * days that followed. A static read of migration text cannot observe a live policy, and what
 * moved the policy was a later migration rather than an edit to the one being read.
 *
 * (The replacement turned out to be TIGHTER: `user_has_capability` resolves through
 * `auth.uid()`, NULL for anon, so anon can now insert nothing where before it could insert
 * `pending` rows. Nobody knew that for 8 days, which is the defect. See
 * `.claude/plans/2026-08-11-giving-gate-truth/spec.md`.)
 *
 * So this file does NOT assert a policy predicate. A policy predicate is a live fact and
 * belongs to `npm run money:posture`, which introspects `pg_policy` and fails closed without
 * a connection. What a static test CAN honestly prove is that the live guard is wired and
 * covers the tables it claims to: the script exists, the npm entry exists, and the committed
 * baseline actually names the money tables.
 *
 * If you are here because this test went red, the fix is never to widen it. Either the guard
 * lost coverage of a money table, or someone removed it.
 */

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../../..');
const PROBE = resolve(ROOT, 'scripts/audit/money_write_posture.mjs');
const BASELINE = resolve(ROOT, 'scripts/audit/money_write_posture_baseline.json');
const PKG = resolve(ROOT, 'package.json');

/** The tables whose write policies must stay under live guard. */
const MONEY_TABLES = ['donations', 'financial_transactions', 'nonprofit_funds'] as const;

describe('money write posture guard is wired', () => {
  it('the live probe script exists', () => {
    expect(existsSync(PROBE)).toBe(true);
  });

  it('is reachable as npm run money:posture', () => {
    const pkg = JSON.parse(readFileSync(PKG, 'utf8')) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.['money:posture']).toBe('node scripts/audit/money_write_posture.mjs');
  });

  it('fails closed when no database connection is available', () => {
    // The property that separates this guard from the one it replaces: absent evidence must
    // never read as a pass. Asserted against the source, because running it without a
    // connection is exactly what CI does.
    const src = readFileSync(PROBE, 'utf8');
    expect(src).toMatch(/--allow-skip/);
    expect(src).toMatch(/process\.exit\(1\)/);
  });

  it('the committed baseline covers every money table', () => {
    expect(existsSync(BASELINE)).toBe(true);
    const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as {
      tables?: string[];
      fingerprints?: Record<string, string>;
      policies?: Array<{ table: string }>;
    };
    for (const table of MONEY_TABLES) {
      expect(baseline.tables ?? []).toContain(table);
    }
    // A baseline naming the tables but fingerprinting nothing would be coverage on paper only.
    expect(Object.keys(baseline.fingerprints ?? {}).length).toBeGreaterThan(0);
    const covered = new Set((baseline.policies ?? []).map((p) => p.table));
    for (const table of MONEY_TABLES) {
      expect(covered).toContain(table);
    }
  });

  it('the superseded fake-green guard is gone, not left alongside this one', () => {
    // Two guards disagreeing about the same policy is how the stale one gets trusted.
    expect(existsSync(resolve(here, 'donationsVerifiedInsertRls.test.ts'))).toBe(false);
  });
});
