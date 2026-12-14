import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Edge (Deno) tests must live in `supabase/functions/tests/`, and nowhere else
 * under `supabase/functions`.
 *
 * `vite.config.js` excludes exactly that one directory from the vitest run. A
 * Deno test placed beside the code it tests is therefore collected by vitest,
 * which cannot resolve a `https://deno.land/...` import and fails the entire
 * file at collection time.
 *
 * This is a real cost, not a hypothetical: `artifactCompose.test.ts` was written
 * into `_shared/phil/skills/` on 2026-08-17, passed `deno test` perfectly,
 * passed every targeted vitest run, and then failed the `tests` gate at
 * `cell:land` and rolled the merge back. The signal was maximally confusing,
 * because the file that fails is not the file that is wrong from the runner's
 * point of view, and the land log was truncated before the cause.
 *
 * The convention already existed. Every other Edge test was already in
 * `tests/`. Nothing enforced it, so following it was a matter of noticing.
 */
// process.cwd() is the repo root under vitest; import.meta.url is a virtual
// module URL here and does not resolve to a real path.
const ROOT = join(process.cwd(), 'supabase', 'functions');
const ALLOWED = 'tests';

function testFilesOutsideAllowed(dir: string, rel = ''): string[] {
  let found: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    const here = rel ? `${rel}/${entry}` : entry;
    if (statSync(full).isDirectory()) {
      if (!rel && entry === ALLOWED) continue; // the one place they belong
      found = found.concat(testFilesOutsideAllowed(full, here));
    } else if (/\.test\.tsx?$/.test(entry)) {
      found.push(here);
    }
  }
  return found;
}

describe('edge test placement', () => {
  it('keeps every Deno test inside supabase/functions/tests', () => {
    expect(testFilesOutsideAllowed(ROOT)).toEqual([]);
  });
});
