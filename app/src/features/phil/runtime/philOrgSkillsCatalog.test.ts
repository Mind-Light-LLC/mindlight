/**
 * Org-built slash-skill catalog: the "listed if and only if routable" invariant.
 *
 * `philOrgSkillsCatalog.ts` powers the composer menu and the gold token
 * overlay for org-built skills. Its `refreshOrgSlashSkills` MIRRORS the Edge
 * loader's skip graph and derives the advertised `/token` from `recipe.slug`
 * (the field the Edge routes on), so the menu advertises exactly the tokens
 * the Edge will claim. These tests pin that invariant two ways:
 *
 *   - DRIFT GUARDS read the Edge sources as text and fail the build when the
 *     client constants (`SKILL_SLASH_PATTERN`, `ORG_SKILLS_MAX`) or the
 *     `listRoutable` query drift from their Edge mirrors (the `.claude/rules/
 *     edge-functions.md` no-cross-runtime-import rule forbids importing, so a
 *     hand mirror with nothing checking it is how this bug got in).
 *   - BEHAVIOUR tests feed `refreshOrgSlashSkills` the SAME row shapes the
 *     Deno `philv3-org-skill-recipes.test.ts` feeds `loadOrgSkillRecipes` and
 *     assert the SAME advertised set, so a row the Edge skips is a row the
 *     menu skips for the same reason.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SKILL_SLASH_PATTERN } from './philOrgSkillsCatalog';

// A fresh `listRoutable` mock per test; the catalog calls this instead of the
// DB. Hoisted so the `vi.mock` factory (which runs before imports) can close
// over the same function reference.
const listRoutable = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({ philOrgSkillsApi: { listRoutable } }));

const EDGE_WORKSPACE = resolve(
  __dirname,
  '../../../../supabase/functions/_shared/philV3/skills/workspace.ts',
);
const EDGE_ORG_SKILL_RECIPES = resolve(
  __dirname,
  '../../../../supabase/functions/phil/lib/orgSkillRecipes.ts',
);
const CLIENT_PHIL_ORG_SKILLS = resolve(__dirname, '../../../api/domains/philOrgSkills.ts');

// ─── Drift guards: the client constants + query mirror the Edge ──────────────

describe('philOrgSkillsCatalog drift guards (client mirrors Edge)', () => {
  it('SKILL_SLASH_PATTERN matches the Edge workspace.ts bound', () => {
    const edge = readFileSync(EDGE_WORKSPACE, 'utf8');
    const match = edge.match(/export const SKILL_SLASH_PATTERN = (\/.*?\/);/);
    expect(match?.[1], 'Edge SKILL_SLASH_PATTERN must be exported and parseable').toBeDefined();
    expect(SKILL_SLASH_PATTERN.toString()).toBe(match![1]);
  });

  it('ORG_SKILLS_MAX matches the Edge loader cap', () => {
    const edge = readFileSync(EDGE_ORG_SKILL_RECIPES, 'utf8');
    const client = readFileSync(CLIENT_PHIL_ORG_SKILLS, 'utf8');
    const edgeN = edge.match(/export const ORG_SKILLS_MAX = (\d+);/)?.[1];
    const clientN = client.match(/export const ORG_SKILLS_MAX = (\d+);/)?.[1];
    expect(edgeN, 'Edge ORG_SKILLS_MAX must be exported').toBeDefined();
    expect(clientN, 'client ORG_SKILLS_MAX must be exported').toBeDefined();
    expect(Number(edgeN)).toBe(Number(clientN));
    expect(Number(clientN)).toBe(24);
  });

  it('listRoutable query mirrors the Edge loadOrgSkillRecipes query', () => {
    const edge = readFileSync(EDGE_ORG_SKILL_RECIPES, 'utf8');
    const client = readFileSync(CLIENT_PHIL_ORG_SKILLS, 'utf8');
    // Scope the client check to the listRoutable block so a change to the
    // Settings `list` method cannot satisfy it by accident.
    const listRoutableBlock = client.slice(
      client.indexOf('listRoutable:'),
      client.indexOf('setStatus:'),
    );
    expect(listRoutableBlock.length).toBeGreaterThan(0);
    const fragments = [
      "from('phil_org_skills')",
      ".eq('nonprofit_id', nonprofitId)",
      ".eq('status', 'active')",
      ".is('deleted_at', null)",
      ".order('order_index'",
      ".order('created_at'",
      '.limit(ORG_SKILLS_MAX)',
    ];
    for (const frag of fragments) {
      expect(edge, `Edge loadOrgSkillRecipes should contain ${frag}`).toContain(frag);
      expect(listRoutableBlock, `client listRoutable should contain ${frag}`).toContain(frag);
    }
  });
});

// ─── Behaviour: every Edge skip is a menu skip on the same row ───────────────

interface RoutableRow {
  slug: string;
  title: string;
  description: string;
  recipe: Record<string, unknown> | null;
}

function routable(slug: string, recipeSlug: string = slug, title = `Skill ${slug}`): RoutableRow {
  return {
    slug,
    title,
    description: `Writes the ${slug} document`,
    recipe: { slug: recipeSlug, workspace: 'donors' },
  };
}

function idsOf(rows: { id: string }[]): string[] {
  return rows.map((r) => r.id);
}

describe('refreshOrgSlashSkills: derives the token from recipe.slug', () => {
  // The catalog holds module-level state (`entries`, `loadedForNonprofit`).
  // Resetting modules between tests gives each one a fresh empty catalog, so a
  // fail-soft early-return cannot leak a prior test's rows.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mod: any;
  beforeEach(async () => {
    listRoutable.mockReset();
    vi.resetModules();
    mod = await import('./philOrgSkillsCatalog');
  });

  it('lists valid active rows under their recipe.slug', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [routable('volunteer-spotlight'), routable('donor-circle')],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-1');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['volunteer-spotlight', 'donor-circle']);
  });

  it('ignores an empty / falsy nonprofit id', async () => {
    await mod.refreshOrgSlashSkills('   ');
    expect(listRoutable).not.toHaveBeenCalled();
    expect(mod.getOrgSlashSkills()).toEqual([]);
  });

  it('caps at the rows listRoutable returns (the Edge cap is in the query)', async () => {
    const data = Array.from({ length: 30 }, (_, i) => {
      const slug = `org-skill-${String(i + 1).padStart(2, '0')}`;
      return routable(slug);
    });
    // listRoutable mirrors the Edge: it caps to ORG_SKILLS_MAX at the DB, so
    // the catalog sees at most 24. Feed 24 to stand in for the capped set and
    // confirm the catalog advertises every one (no further cap, no skips).
    listRoutable.mockResolvedValueOnce({ data: data.slice(0, 24), error: null });
    await mod.refreshOrgSlashSkills('np-cap');
    expect(mod.getOrgSlashSkills()).toHaveLength(24);
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(
      Array.from({ length: 24 }, (_, i) => `org-skill-${String(i + 1).padStart(2, '0')}`),
    );
  });

  it('skips a row whose recipe.slug fails SKILL_SLASH_PATTERN (mirrors the Edge parse skip)', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [routable('bad', 'Bad Slug!'), routable('volunteer-spotlight')],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-shape');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['volunteer-spotlight']);
  });

  it('skips a row whose slug column diverges from recipe.slug (the cross-check)', async () => {
    // The column reads "menu-name", the jsonb reads "router-name": the menu
    // must NOT advertise /menu-name (dead) and the catalog must NOT advertise
    // /router-name either, because the Edge cross-check skips the whole row.
    listRoutable.mockResolvedValueOnce({
      data: [routable('menu-name', 'router-name'), routable('real-skill')],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-divergent');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['real-skill']);
  });

  it('skips a recipe.slug shadowing a built-in (mirrors the Edge BUILT_IN_SLUGS skip)', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [routable('thank-you-letter', 'thank-you-letter'), routable('volunteer-spotlight')],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-shadow');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['volunteer-spotlight']);
  });

  it('dedupes within-org by recipe.slug, keeping the first', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [
        routable('dup-skill', 'dup-skill', 'First'),
        routable('dup-skill', 'dup-skill', 'Second'),
      ],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-dup');
    const skills = mod.getOrgSlashSkills();
    expect(idsOf(skills)).toEqual(['dup-skill']);
    expect(skills[0].label).toBe('First');
  });

  it('skips a row whose recipe is null or missing a slug', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [
        { slug: 'null-recipe', title: 'Null', description: 'd', recipe: null },
        { slug: 'no-slug', title: 'NoSlug', description: 'd', recipe: { workspace: 'donors' } },
        routable('volunteer-spotlight'),
      ],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-null');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['volunteer-spotlight']);
  });

  it('files each skill under the workspace the recipe declares (phil when absent)', async () => {
    listRoutable.mockResolvedValueOnce({
      data: [
        {
          slug: 'donors-skill',
          title: 'D',
          description: 'd',
          recipe: { slug: 'donors-skill', workspace: 'donors' },
        },
        {
          slug: 'programs-skill',
          title: 'P',
          description: 'd',
          recipe: { slug: 'programs-skill', workspace: 'programs' },
        },
        {
          slug: 'unplaced-skill',
          title: 'U',
          description: 'd',
          recipe: { slug: 'unplaced-skill', workspace: 'made-up' },
        },
        { slug: 'no-ws', title: 'N', description: 'd', recipe: { slug: 'no-ws' } },
      ],
      error: null,
    });
    await mod.refreshOrgSlashSkills('np-ws');
    const byId = new Map(
      mod.getOrgSlashSkills().map((s: { id: string; workspace: string }) => [s.id, s.workspace]),
    );
    expect(byId.get('donors-skill')).toBe('donors');
    expect(byId.get('programs-skill')).toBe('programs');
    expect(byId.get('unplaced-skill')).toBe('phil'); // unknown degrades, not rejects
    expect(byId.get('no-ws')).toBe('phil'); // absent degrades to phil
  });

  it('degrades silently on a read error (built-ins keep working; no throw)', async () => {
    listRoutable.mockResolvedValueOnce({ data: [], error: { message: 'boom' } });
    await expect(mod.refreshOrgSlashSkills('np-err')).resolves.toBeUndefined();
    // A fresh catalog stays empty when its only fetch failed.
    expect(mod.getOrgSlashSkills()).toEqual([]);
  });

  it('replaces the entries on a second refresh (no stale rows from a prior load)', async () => {
    listRoutable.mockResolvedValueOnce({ data: [routable('old-skill')], error: null });
    await mod.refreshOrgSlashSkills('np-reload');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['old-skill']);
    listRoutable.mockResolvedValueOnce({ data: [routable('new-skill')], error: null });
    await mod.refreshOrgSlashSkills('np-reload');
    expect(idsOf(mod.getOrgSlashSkills())).toEqual(['new-skill']);
  });
});

// ─── Pure helper: SKILL_SLASH_PATTERN is the Edge parser's slug bound ────────

describe('SKILL_SLASH_PATTERN', () => {
  it('accepts kebab-case tokens 2..40 chars and rejects everything else', () => {
    expect(SKILL_SLASH_PATTERN.test('donor-circle')).toBe(true);
    expect(SKILL_SLASH_PATTERN.test('a')).toBe(false); // too short (< 2)
    expect(SKILL_SLASH_PATTERN.test('ab')).toBe(true); // min length 2
    expect(SKILL_SLASH_PATTERN.test('a'.repeat(40))).toBe(true); // max length 40
    expect(SKILL_SLASH_PATTERN.test('a'.repeat(41))).toBe(false); // over 40
    expect(SKILL_SLASH_PATTERN.test('Bad-Slug')).toBe(false); // uppercase
    expect(SKILL_SLASH_PATTERN.test('snake_case')).toBe(false); // underscore
    expect(SKILL_SLASH_PATTERN.test('has space')).toBe(false); // space
    expect(SKILL_SLASH_PATTERN.test('-leading')).toBe(false); // leading hyphen
    expect(SKILL_SLASH_PATTERN.test('1starts-digit')).toBe(false); // leading digit
  });
});
