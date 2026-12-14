/**
 * The app and Phil must agree on who sees which records. The app's checks live
 * in `src/` (WorkspaceContext's capability booleans, the leadership role list)
 * and the database's in `user_has_capability`; Phil's live in this package.
 * This test reads all three as text and fails when any of them names a
 * different capability key or role list, so a change on one side cannot ship
 * without the other.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { LEADERSHIP_ROLES, RECORD_KIND_CAPABILITY } from './recordAccess.ts';
import { describe, expect, it } from './testCompat.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

function quotedList(text: string, anchor: RegExp): string[] {
  const m = anchor.exec(text);
  if (!m) throw new Error(`anchor not found: ${anchor}`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
}

describe('app parity', () => {
  it('canViewFinancials checks the finance capability', () => {
    const ctx = read('src/contexts/WorkspaceContext.tsx');
    const block = /canViewFinancials:([\s\S]*?),\n/.exec(ctx)?.[1] ?? '';
    expect(block).toContain(`hasCapability('${RECORD_KIND_CAPABILITY.finance}')`);
  });

  it('the volunteer gate checks the volunteers capability', () => {
    const ctx = read('src/contexts/WorkspaceContext.tsx');
    expect(ctx).toContain(
      `canManageVolunteers: hasCapability('${RECORD_KIND_CAPABILITY.volunteers}')`,
    );
  });

  it('the app leadership roles are the same set', () => {
    const roles = quotedList(
      read('src/lib/nonprofitTeamRoles.ts'),
      /DASHBOARD_LEADERSHIP_ROLES[^=]*=\s*\[([\s\S]*?)\]/,
    );
    expect(roles).toEqual([...LEADERSHIP_ROLES].sort());
  });

  it('the database bypass roles and the donations rule match', () => {
    const fn = read('supabase/migrations/20260601120000_fix_user_has_capability_backdoor.sql');
    expect(quotedList(fn, /role in \(([^)]*)\)/i)).toEqual([...LEADERSHIP_ROLES].sort());
    expect(RECORD_KIND_CAPABILITY.donors).toBe(RECORD_KIND_CAPABILITY.finance);
  });
});
