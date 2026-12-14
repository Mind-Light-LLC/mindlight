/**
 * Drift guard for the client mirror of the Edge recipe catalog.
 *
 * `.claude/rules/edge-functions.md` forbids importing across the runtime
 * boundary, so `philRecipeSlashSkills.ts` restates what
 * `supabase/functions/_shared/philV3/skills/recipeCatalog.ts` declares. A hand
 * mirror with nothing checking it is how the composer menu came to advertise
 * tokens the router would not honour, so this reads the Edge file as TEXT and
 * fails when the two stop agreeing.
 *
 * Text, not import: the Edge module is Deno and pulls in `https://` specifiers
 * that Vitest cannot resolve. Parsing the literal is enough, because the fields
 * being checked are the ones a person edits by hand.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHIL_RECIPE_SLASH_SKILLS } from './philRecipeSlashSkills';

const EDGE_CATALOG = resolve(
  __dirname,
  '../../../../supabase/functions/_shared/philV3/skills/recipeCatalog.ts',
);

/** Every `slug` / `workspace` pair declared in the Edge catalog literal. */
function edgeRecipes(): { slug: string; workspace: string }[] {
  const source = readFileSync(EDGE_CATALOG, 'utf8');
  const matches = source.matchAll(/slug:\s*'([a-z0-9-]+)',\s*\n\s*workspace:\s*'([a-z-]+)',/g);
  return [...matches].map((m) => ({ slug: m[1], workspace: m[2] }));
}

describe('philRecipeSlashSkills mirrors the Edge recipe catalog', () => {
  it('reads a non-empty Edge catalog (the parse itself must not silently fail)', () => {
    // Without this the regex could stop matching after a formatting change and
    // every assertion below would pass vacuously against an empty list.
    expect(edgeRecipes().length).toBeGreaterThan(0);
  });

  it('lists exactly the Edge slugs, in the same order', () => {
    expect(PHIL_RECIPE_SLASH_SKILLS.map((r) => r.id)).toEqual(edgeRecipes().map((r) => r.slug));
  });

  it('files each recipe under the workspace the Edge catalog declares', () => {
    const edge = new Map(edgeRecipes().map((r) => [r.slug, r.workspace]));
    for (const recipe of PHIL_RECIPE_SLASH_SKILLS) {
      expect(recipe.workspace, `workspace for /${recipe.id}`).toBe(edge.get(recipe.id));
    }
  });

  it('does not restate skill-builder, which is a manifest skill', () => {
    // It moved into the generated catalog; carrying it here too would put two
    // rows with the same token in the menu.
    expect(PHIL_RECIPE_SLASH_SKILLS.map((r) => r.id)).not.toContain('skill-builder');
  });
});
