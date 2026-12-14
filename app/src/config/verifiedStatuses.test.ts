import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERIFIED_NONPROFIT_STATUSES, isVerifiedNonprofitStatus } from './verifiedStatuses';

/**
 * Cross-runtime parity for what `verification_status` means by "verified".
 *
 * WHY THIS FILE EXISTS. Browser and Edge each hold their own copy of the
 * verified-status list, because neither can import from the other.
 * Each copy carried a comment instructing the next reader to change both,
 * and nothing checked that anyone had. That is not a hypothetical: the browser
 * copy used to test for a plain `'verified'` while the Edge gate accepted only
 * `document_verified` / `fully_verified`, so an org set to `'verified'` would
 * have been shown donate-eligible copy and then refused by the server. It was
 * survivable only because no org holds any value yet.
 *
 * So the instruction is now a test. It reads the Edge runtime module as TEXT,
 * which is the only thing a vitest run can do with a Deno module, and compares
 * its declared list to the browser constant this repo imports for real.
 *
 * What that does and does not prove. It proves the SOURCE lists agree,
 * which is the drift this catches. It does not prove the deployed Edge function
 * matches this tree, and it is not evidence about which values the live
 * `nonprofits` check constraint permits. Both of those are live facts and
 * neither is claimed here.
 *
 * If you are here because this went red, the fix is to make the lists agree.
 * Never widen the comparison, and never delete a mirror to get a pass.
 */

const MIRRORS = [
  {
    label: 'Edge donation gate',
    path: 'supabase/functions/_shared/donationEligibility.ts',
    constant: 'DONATION_VERIFIED_STATUSES',
  },
] as const;

/**
 * Pull `export const <constant> = ['a', 'b'] as const;` out of a source file.
 *
 * Throws rather than returning empty when the declaration is not found. An
 * unparseable mirror is the same risk as a drifted one: a regex that quietly
 * matches nothing would compare `[]` to `[]` and report parity between two
 * files it never read.
 */
function readStatusList(relPath: string, constant: string): string[] {
  const source = readFileSync(join(process.cwd(), relPath), 'utf8');
  const declared = new RegExp(`export const ${constant}\\s*=\\s*\\[([^\\]]*)\\]`).exec(source);
  const body = declared?.[1];
  if (body === undefined) {
    throw new Error(
      `${relPath} no longer declares "export const ${constant} = [...]". This test compares ` +
        `source text, so it fails rather than silently comparing nothing. Point it at the new ` +
        `declaration, or reconcile the mirror it was watching.`,
    );
  }
  return [...body.matchAll(/['"]([^'"]+)['"]/g)]
    .map((match) => match[1])
    .filter((value): value is string => typeof value === 'string');
}

describe('verified-status parity across runtimes', () => {
  it.each(MIRRORS)('the $label declares a readable list', ({ path, constant }) => {
    expect(readStatusList(path, constant).length).toBeGreaterThan(0);
  });

  it.each(MIRRORS)('the $label matches the browser list exactly', ({ path, constant }) => {
    expect(readStatusList(path, constant)).toEqual([...VERIFIED_NONPROFIT_STATUSES]);
  });

  it('no runtime accepts a bare "verified", which the column cannot hold', () => {
    // The exact shape of the original disagreement, pinned in all three places.
    expect(isVerifiedNonprofitStatus('verified')).toBe(false);
    for (const { path, constant } of MIRRORS) {
      expect(readStatusList(path, constant)).not.toContain('verified');
    }
  });
});

describe('isVerifiedNonprofitStatus', () => {
  it.each([...VERIFIED_NONPROFIT_STATUSES])('accepts %s', (status) => {
    expect(isVerifiedNonprofitStatus(status)).toBe(true);
  });

  it.each(['unverified', 'email_verified', 'phone_verified', 'in_review', 'pending_review'])(
    'rejects %s, which is a real ladder rung but not the donation bar',
    (status) => {
      expect(isVerifiedNonprofitStatus(status)).toBe(false);
    },
  );

  it.each([null, undefined, '', '   '])('rejects %s rather than throwing', (status) => {
    expect(isVerifiedNonprofitStatus(status)).toBe(false);
  });

  it('tolerates the casing and padding a hand-set value arrives with', () => {
    expect(isVerifiedNonprofitStatus('  Fully_Verified  ')).toBe(true);
  });
});
