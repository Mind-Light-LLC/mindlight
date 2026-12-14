import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * RLS-shape sanity for nonprofit_field_facts (build-plan 4.2).
 *
 * Static assertions over the migration SQL (no database). The verified-data resolver projection holds org
 * data that can mirror sensitive Mission Ledger fields, so the table MUST be default-deny:
 *   - RLS enabled,
 *   - a member-scoped SELECT policy (read-gated to nonprofit team + platform admin), NO anon read,
 *   - NO app-role INSERT / UPDATE / DELETE policy (writes are service-role / Edge only),
 *   - the live-winner partial unique index (the projection invariant).
 * These are the same guarantees the migration comment promises; this test fails closed if a later edit
 * loosens them.
 */

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATION = resolve(
  here,
  '../../../../supabase/migrations/20260618063257_nonprofit_field_facts.sql',
);

function sql(): string {
  return readFileSync(MIGRATION, 'utf8');
}

/**
 * The migration with SQL line comments (`-- ...`) stripped, so a score-integrity scan checks the actual
 * DDL, not the prose that (correctly) names the forbidden signals to forbid them.
 */
function ddlOnly(): string {
  return sql()
    .split('\n')
    .map((line) => {
      const idx = line.indexOf('--');
      return idx === -1 ? line : line.slice(0, idx);
    })
    .join('\n');
}

describe('nonprofit_field_facts migration - RLS posture', () => {
  it('enables row level security on the table', () => {
    expect(sql()).toMatch(/alter table public\.nonprofit_field_facts enable row level security/i);
  });

  it('defines a member-scoped SELECT policy (team membership + platform admin)', () => {
    const text = sql();
    expect(text).toMatch(/create policy nonprofit_field_facts_select/i);
    expect(text).toMatch(/for select/i);
    expect(text).toMatch(/_internal\.is_member_of_tenant\(nonprofit_id\)/i);
    expect(text).toMatch(/_internal\.is_platform_admin\(\)/i);
  });

  it('grants NO write policy to app roles (no INSERT / UPDATE / DELETE policy exists)', () => {
    // Scan the DDL (comments stripped) so the prose listing the forbidden operations is not a false match.
    const text = ddlOnly().toLowerCase();
    // The only policy is the SELECT policy: exactly one create-policy and one for-select clause.
    expect((text.match(/create policy/g) ?? []).length).toBe(1);
    expect(text).toContain('for select');
    expect(text).not.toContain('for insert');
    expect(text).not.toContain('for update');
    expect(text).not.toContain('for delete');
  });

  it('never opens an anon / public read (no permissive true predicate, no anon grant)', () => {
    const text = ddlOnly().toLowerCase();
    expect(text).not.toContain('using (true)');
    expect(text).not.toContain('to anon');
  });

  it('enforces the single live winner via a partial unique index on (nonprofit_id, field_key)', () => {
    const text = sql();
    expect(text).toMatch(
      /create unique index[\s\S]*?on public\.nonprofit_field_facts \(nonprofit_id, field_key\)[\s\S]*?where valid_to is null/i,
    );
  });

  it('CHECK-constrains provided_or_inferred and the L0..L4 ladder (no tier/payment/partner column)', () => {
    const text = sql();
    expect(text).toMatch(/check \(provided_or_inferred in \('provided', 'inferred'\)\)/i);
    expect(text).toMatch(/check \(verification_level in \('L0', 'L1', 'L2', 'L3', 'L4'\)\)/i);
    // Score-integrity: NO tier / payment / partner column. Scan only the create-table column body of the
    // comment-stripped DDL (ddlOnly), so neither the `comment on` prose nor the inline `-- ...` notes, which
    // name those words precisely to forbid them, can false-match.
    const body = /create table[\s\S]*?\(([\s\S]*?)\n\);/i.exec(ddlOnly());
    expect(body).not.toBeNull();
    expect(body?.[1].toLowerCase()).not.toMatch(/\b(tier|payment|partner|plan_id|stripe)\b/);
  });
});
