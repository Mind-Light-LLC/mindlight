import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { B, tokenize } from '../../../scripts/audit/definerGrantSqlLex.mjs';

const PRIVILEGE_ROLES = new Set(['anon', 'authenticated']);
const TABLE_PRIVILEGES = [
  'select',
  'insert',
  'update',
  'delete',
  'truncate',
  'references',
  'trigger',
] as const;
const ID_PATTERN = '[A-Za-z0-9_."]+';
const GRANT_RX = new RegExp(
  `^grant\\s+([\\s\\S]+?)\\s+on\\s+(?:table\\s+)?(${ID_PATTERN})\\s+to\\s+([\\s\\S]+)$`,
  'is',
);
const REVOKE_RX = new RegExp(
  `^revoke\\s+([\\s\\S]+?)\\s+on\\s+(?:table\\s+)?(${ID_PATTERN})\\s+from\\s+([\\s\\S]+)$`,
  'is',
);

interface PrivilegeProbe {
  key: string;
  expect: 'present' | 'absent';
}

function safeIdent(name: string): string | null {
  const bare = String(name).split('.').pop()?.replace(/"/g, '').trim().toLowerCase() ?? '';
  return /^[a-z_][a-z0-9_]*$/.test(bare) ? bare : null;
}

function privilegeProbes(
  privText: string,
  table: string,
  roleText: string,
  expectValue: 'present' | 'absent',
): PrivilegeProbe[] {
  const tbl = safeIdent(table);
  if (!tbl) return [];
  const roles = roleText
    .split(',')
    .map((r) => r.trim().toLowerCase().replace(/;$/, ''))
    .filter((r) => PRIVILEGE_ROLES.has(r));
  const privs = /\ball\b/i.test(privText)
    ? [...TABLE_PRIVILEGES]
    : privText
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter((p): p is (typeof TABLE_PRIVILEGES)[number] =>
          (TABLE_PRIVILEGES as readonly string[]).includes(p),
        );
  if (!roles.length || !privs.length) return [];
  return roles.flatMap((role) =>
    privs.map((priv) => ({ key: `privilege:${tbl}:${role}:${priv}`, expect: expectValue })),
  );
}

/**
 * Derive final per-table privilege claims from comment-stripped SQL statements.
 * Only the last claim per key survives, matching batchStatus.mjs collapseByKey.
 */
function probesFor(sql: string): PrivilegeProbe[] {
  const last = new Map<string, PrivilegeProbe>();
  for (const raw of sql.split(';')) {
    const stmt = raw.trim();
    if (!/^(?:grant|revoke)\b/i.test(stmt)) continue;
    if (/\b(?:all\s+tables|in\s+schema|on\s+(?:schema|function|sequence|database))\b/i.test(stmt))
      continue;
    const grantMatch = GRANT_RX.exec(stmt);
    const hit = grantMatch ?? REVOKE_RX.exec(stmt);
    if (!hit) continue;
    for (const probe of privilegeProbes(
      hit[1],
      hit[2],
      hit[3],
      grantMatch ? 'present' : 'absent',
    )) {
      last.set(probe.key, probe);
    }
  }
  return [...last.values()];
}

const verbs = ['insert', 'update', 'delete', 'references', 'trigger'];
const revoke = `revoke ${verbs.join(', ')} on public.nonprofits_public from anon, authenticated;`;
const migration = readFileSync(
  resolve(
    process.cwd(),
    'supabase/migrations/20260925003815_revoke_nonprofits_public_anon_writes.sql',
  ),
  'utf8',
);

// This is static migration intent, not a live ACL or effective privilege test.
function hasRequiredRevocations(sql: string): boolean {
  const lexed = tokenize(sql);
  if (lexed.errors.length) return false;
  for (const body of lexed.bodies) {
    const nested = tokenize(body);
    if (nested.errors.length || /\b(grant|revoke|execute|create|alter|drop)\b/i.test(nested.text))
      return false;
  }
  const statements: string[] = lexed.text
    .split(';')
    .map((s: string) => s.trim())
    .filter(Boolean);
  const explicit =
    /^(grant|revoke)\s+(?:all(?:\s+privileges)?|[a-z]+(?:\s*,\s*[a-z]+)*)\s+on\s+(?:table\s+)?public\.nonprofits_public\s+(?:to|from)\s+(?:anon|authenticated)(?:\s*,\s*(?:anon|authenticated))*$/i;
  for (const statement of statements) {
    const body = /^do\s+(.+)$/i.exec(statement)?.[1];
    if (body?.startsWith(B) && body.endsWith(B) && /^\d+$/.test(body.slice(1, -1))) continue;
    if (!explicit.test(statement)) return false;
  }
  const final = new Map(
    probesFor(lexed.text).map((probe: { key: string; expect: string }) => [
      probe.key,
      probe.expect,
    ]),
  );
  return ['anon', 'authenticated'].every(
    (role) =>
      verbs.every(
        (verb) => final.get(`privilege:nonprofits_public:${role}:${verb}`) === 'absent',
      ) && final.get(`privilege:nonprofits_public:${role}:select`) !== 'absent',
  );
}

describe('nonprofits_public explicit migration privileges', () => {
  it('revokes the complete intended set for both browser roles', () => {
    expect(hasRequiredRevocations(revoke)).toBe(true);
    expect(hasRequiredRevocations(migration)).toBe(true);
  });

  it.each([
    ['comment only', `-- ${revoke}`],
    ['block comment only', `/* ${revoke} */`],
    ['one verb', 'revoke update on public.nonprofits_public from anon, authenticated;'],
    ['missing authenticated', revoke.replace(', authenticated', '')],
    ['missing anon', revoke.replace('anon, ', '')],
    ['later regrant', `${revoke} grant update on public.nonprofits_public to authenticated;`],
    ['later broad regrant', `${revoke} grant all on public.nonprofits_public to anon;`],
    ['PUBLIC regrant', `${revoke} grant insert on public.nonprofits_public to public;`],
    ['SELECT removal', `${revoke} revoke select on public.nonprofits_public from anon;`],
    ['unterminated comment', `${revoke} /* invalid`],
    ['wrong schema', revoke.replace('public.nonprofits_public', 'private.nonprofits_public')],
    ['view replacement', `${revoke} create or replace view public.nonprofits_public as select 1;`],
    ['column grant', `${revoke} grant update(name) on public.nonprofits_public to anon;`],
    [
      'dynamic regrant',
      `${revoke} do $$ begin execute 'grant update on public.nonprofits_public to anon'; end; $$;`,
    ],
  ])('rejects %s', (_label, sql) => {
    expect(hasRequiredRevocations(sql)).toBe(false);
  });

  it('honors the last explicit privilege statement', () => {
    expect(
      hasRequiredRevocations(
        `grant all on public.nonprofits_public to anon, authenticated; ${revoke}`,
      ),
    ).toBe(true);
  });
});
