/**
 * `philOrgSkillsApi.listRoutable`: the composer-catalog read that MIRRORS the
 * Edge org-skill loader's query. These tests pin the query shape (so a drift
 * guard can compare it to `loadOrgSkillRecipes`) and the per-row contract it
 * returns, against a Supabase-shaped fake that applies the same filters /
 * order / limit the DB would.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeCall {
  op: string;
  table?: string;
  cols?: string;
  col?: string;
  val?: unknown;
  ascending?: boolean;
  n?: number;
}

const state = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  error: false as boolean,
  calls: [] as FakeCall[],
}));

function cmp(a: unknown, b: unknown, ascending: boolean): number {
  const av = typeof a === 'number' ? a : String(a ?? '');
  const bv = typeof b === 'number' ? b : String(b ?? '');
  const r = av < bv ? -1 : av > bv ? 1 : 0;
  return ascending ? r : -r;
}

vi.mock('@api/client', () => {
  const build = (input: Array<Record<string, unknown>>) => {
    // Local copy so filter/order chains do not mutate `state.rows`.
    let rows = input;
    const calls = state.calls;
    const chain = {
      select(cols: string) {
        calls.push({ op: 'select', cols });
        return chain;
      },
      eq(col: string, val: unknown) {
        calls.push({ op: 'eq', col, val });
        rows = rows.filter((r) => r[col] === val);
        return chain;
      },
      is(col: string, val: unknown) {
        calls.push({ op: 'is', col, val });
        rows = rows.filter((r) => (r[col] ?? null) === val);
        return chain;
      },
      order(col: string, o: { ascending?: boolean }) {
        calls.push({ op: 'order', col, ascending: o?.ascending });
        rows = [...rows].sort((a, b) => cmp(a[col], b[col], o?.ascending !== false));
        return chain;
      },
      limit(n: number) {
        calls.push({ op: 'limit', n });
        return Promise.resolve(
          state.error
            ? { data: null, error: { message: 'boom' } }
            : { data: rows.slice(0, n), error: null },
        );
      },
    };
    return chain;
  };
  return {
    default: {
      get supabase() {
        return {
          from(table: string) {
            state.calls.push({ op: 'from', table });
            return build(state.rows);
          },
        };
      },
    },
  };
});

import { ORG_SKILLS_MAX, philOrgSkillsApi } from './philOrgSkills';

const NONPROFIT_ID = 'np-org-1';

function at(i: number): string {
  return new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
}

function routableRow(
  slug: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    nonprofit_id: NONPROFIT_ID,
    slug,
    title: `Skill ${slug}`,
    description: `Writes the ${slug} document`,
    recipe: { slug, workspace: 'donors' },
    status: 'active',
    deleted_at: null,
    order_index: 0,
    created_at: at(0),
    ...overrides,
  };
}

function resetState(): void {
  state.rows = [];
  state.error = false;
  state.calls = [];
}

beforeEach(resetState);

describe('philOrgSkillsApi.listRoutable: query shape', () => {
  it('reads phil_org_skills with the Edge-mirror filters / order / limit', async () => {
    state.rows = [routableRow('volunteer-spotlight')];
    await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    const { calls } = state;
    expect(calls[0]).toEqual({ op: 'from', table: 'phil_org_skills' });
    expect(calls.find((c) => c.op === 'select')?.cols).toBe('slug, title, description, recipe');
    expect(calls.filter((c) => c.op === 'eq').map((c) => [c.col, c.val])).toEqual([
      ['nonprofit_id', NONPROFIT_ID],
      ['status', 'active'],
    ]);
    expect(calls.find((c) => c.op === 'is')).toEqual({ op: 'is', col: 'deleted_at', val: null });
    expect(calls.filter((c) => c.op === 'order').map((c) => [c.col, c.ascending])).toEqual([
      ['order_index', true],
      ['created_at', true],
    ]);
    expect(calls.find((c) => c.op === 'limit')?.n).toBe(ORG_SKILLS_MAX);
    expect(ORG_SKILLS_MAX).toBe(24);
  });
});

describe('philOrgSkillsApi.listRoutable: cap', () => {
  it('caps at ORG_SKILLS_MAX so an org past 24 returns only the oldest 24', async () => {
    state.rows = Array.from({ length: 30 }, (_, i) => {
      const slug = `org-skill-${String(i + 1).padStart(2, '0')}`;
      return routableRow(slug, { created_at: at(i) });
    });
    const res = await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(ORG_SKILLS_MAX);
    expect(res.data.map((r) => r.slug)).toEqual(
      Array.from({ length: 24 }, (_, i) => `org-skill-${String(i + 1).padStart(2, '0')}`),
    );
  });
});

describe('philOrgSkillsApi.listRoutable: filters', () => {
  it('returns only active + undeleted rows (the query filters before the cap)', async () => {
    state.rows = [
      routableRow('active-skill', { status: 'active', created_at: at(0) }),
      routableRow('draft-skill', { status: 'draft', created_at: at(1) }),
      routableRow('disabled-skill', { status: 'disabled', created_at: at(2) }),
      routableRow('deleted-skill', {
        status: 'active',
        deleted_at: '2026-02-01T00:00:00.000Z',
        created_at: at(3),
      }),
      routableRow('other-org', { nonprofit_id: 'np-other', created_at: at(4) }),
    ];
    const res = await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    expect(res.data.map((r) => r.slug)).toEqual(['active-skill']);
  });
});

describe('philOrgSkillsApi.listRoutable: normalization', () => {
  it('projects slug, title, description, recipe and drops a row missing a slug', async () => {
    state.rows = [
      routableRow('volunteer-spotlight', {
        title: 'Volunteer spotlight',
        description: 'Writes the spotlight',
      }),
      {
        nonprofit_id: NONPROFIT_ID,
        slug: '',
        title: 'empty',
        recipe: { slug: 'empty' },
        status: 'active',
        deleted_at: null,
      },
      {
        nonprofit_id: NONPROFIT_ID,
        title: 'no-slug-col',
        recipe: { slug: 'no-slug-col' },
        status: 'active',
        deleted_at: null,
      },
    ];
    const res = await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toEqual({
      slug: 'volunteer-spotlight',
      title: 'Volunteer spotlight',
      description: 'Writes the spotlight',
      recipe: { slug: 'volunteer-spotlight', workspace: 'donors' },
    });
  });

  it('defaults title/description when the columns are absent', async () => {
    state.rows = [
      {
        nonprofit_id: NONPROFIT_ID,
        slug: 'just-a-slug',
        recipe: { slug: 'just-a-slug' },
        status: 'active',
        deleted_at: null,
      },
    ];
    const res = await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    expect(res.data[0]).toEqual({
      slug: 'just-a-slug',
      title: 'just-a-slug',
      description: '',
      recipe: { slug: 'just-a-slug' },
    });
  });
});

describe('philOrgSkillsApi.listRoutable: fail-soft', () => {
  it('returns an empty data array and the error on a read error', async () => {
    state.error = true;
    const res = await philOrgSkillsApi.listRoutable(NONPROFIT_ID);
    expect(res.data).toEqual([]);
    expect(res.error).toEqual({ message: 'boom' });
  });
});
