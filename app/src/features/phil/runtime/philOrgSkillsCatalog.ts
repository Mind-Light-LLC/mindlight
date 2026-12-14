/**
 * Org-built slash-skill catalog: a tiny module store the composer reads.
 *
 * The Edge loads + routes org skills per turn on its own; this store only
 * powers the CLIENT affordances (the slash menu entries and the gold token
 * highlight), so a fetch failure degrades to built-ins-only with zero routing
 * impact. One fetch per workspace per session (`ensureOrgSlashSkillsLoaded`),
 * re-fetchable after a skill_builder approval via `refreshOrgSlashSkills`.
 *
 * `useSyncExternalStore` keeps React consumers reactive; the plain getter
 * keeps the pure token matcher (`matchLeadingSlashSkillToken`) callable
 * outside React. No `any`.
 *
 * LISTED IF AND ONLY IF ROUTABLE. The composer menu and the Edge loader must
 * agree on which org tokens fire. They read the same row set through the same
 * query (`philOrgSkillsApi.listRoutable` mirrors `loadOrgSkillRecipes`), then
 * apply the SAME skip graph so the advertised set equals the routable set:
 *
 *   - derive the `/token` from `recipe.slug` (the jsonb the Edge routes on),
 *     NOT from the row's `slug` column, and validate it with `SKILL_SLASH_PATTERN`
 *     (the same bound `parsePhilSkillRecipe` enforces on the Edge),
 *   - cross-check `row.slug === recipe.slug` and skip the row on a mismatch
 *     (mirroring the Edge cross-check; a divergent column can never advertise
 *     a token the registry does not own), and
 *   - skip a `recipe.slug` that collides with a built-in recipe slug or a
 *     within-org duplicate (mirroring the Edge's `BUILT_IN_SLUGS` + `seen`).
 *
 * A DB CHECK on the `slug` column + a column-restricted UPDATE grant keep the
 * column and the jsonb pinned together, so the cross-check is a last-line
 * guard rather than the primary one. The drift guard in
 * `philOrgSkillsCatalog.test.ts` pins `SKILL_SLASH_PATTERN` and `ORG_SKILLS_MAX`
 * to their Edge sources and the two queries together.
 */

import { useSyncExternalStore } from 'react';
import { philOrgSkillsApi } from '@api';
import { PHIL_SKILL_WORKSPACE_ORDER, type PhilSkillWorkspace } from './philSkillCatalog.generated';
import { PHIL_RECIPE_SLASH_SKILLS } from './philRecipeSlashSkills';

/** One org skill as a composer catalog entry (shape-compatible with PhilSlashSkill). */
export interface OrgSlashSkillEntry {
  id: string;
  label: string;
  goal: string;
  /**
   * Where the org placed this skill, read off the stored recipe. `skill_builder`
   * asks the model to choose one, so a skill a nonprofit builds lands in the
   * right menu group wearing the right accent without anyone editing a map. A
   * row written before that shipped, or one carrying an unrecognised value,
   * files under `phil` rather than being dropped: an unplaced skill is still a
   * working skill.
   */
  workspace: PhilSkillWorkspace;
}

/**
 * The composer-token shape. MIRRORS `SKILL_SLASH_PATTERN` in the Edge
 * `supabase/functions/_shared/philV3/skills/workspace.ts` (the same bound
 * `parsePhilSkillRecipe` enforces on `recipe.slug`). The drift guard in
 * `philOrgSkillsCatalog.test.ts` fails the build when the two stop matching,
 * so a row the menu validates is exactly a row the Edge will route.
 */
export const SKILL_SLASH_PATTERN = /^[a-z][a-z0-9-]{1,39}$/;

/**
 * Built-in recipe slugs an org recipe may not shadow. MIRRORS the Edge
 * `BUILT_IN_SLUGS` (built from `BUILT_IN_SKILL_RECIPES`); `philRecipeSlashSkills`
 * is the client mirror of that catalog, and `philRecipeSlashSkills.test.ts`
 * pins the two together, so this set tracks the Edge's by construction.
 */
const ORG_BUILT_IN_SLUGS = new Set(PHIL_RECIPE_SLASH_SKILLS.map((recipe) => recipe.id));

/** The stored recipe's `workspace`, narrowed; `phil` when absent or unknown. */
function workspaceOf(recipe: Record<string, unknown> | null): PhilSkillWorkspace {
  const value = recipe?.workspace;
  return (PHIL_SKILL_WORKSPACE_ORDER as readonly string[]).includes(value as string)
    ? (value as PhilSkillWorkspace)
    : 'phil';
}

let entries: OrgSlashSkillEntry[] = [];
let loadedForNonprofit: string | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** The current org entries (empty until a workspace load completes). */
export function getOrgSlashSkills(): OrgSlashSkillEntry[] {
  return entries;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reactive React view of the org entries. */
export function useOrgSlashSkills(): OrgSlashSkillEntry[] {
  return useSyncExternalStore(subscribe, getOrgSlashSkills, getOrgSlashSkills);
}

/** Force-refetch (e.g. right after a skill_builder approval created a skill). */
export async function refreshOrgSlashSkills(nonprofitId: string): Promise<void> {
  const trimmed = nonprofitId.trim();
  if (trimmed.length === 0) return;
  // Mirrors the Edge loader's query (filters / order / cap), so the row set
  // the catalog maps IS the row set the Edge routes on; the cap is the Edge's
  // `ORG_SKILLS_MAX`, so an org past 24 skills never advertises a token the
  // Edge never loads.
  const result = await philOrgSkillsApi.listRoutable(trimmed);
  if (result.error) return; // degrade silently: built-ins keep working
  loadedForNonprofit = trimmed;
  const seen = new Set<string>();
  const next: OrgSlashSkillEntry[] = [];
  for (const skill of result.data) {
    const recipe = skill.recipe;
    const recipeSlug = recipe && typeof recipe.slug === 'string' ? recipe.slug : null;
    // Skip rows the Edge would skip: a recipe slug that is missing, misshapen
    // (failing the same bound the Edge parser enforces), divergent from the
    // column slug, a built-in shadow, or a within-org duplicate. Each guard
    // mirrors a line in `loadOrgSkillRecipes`; together they keep the menu's
    // advertised set equal to the Edge's routable set.
    if (!recipeSlug || !SKILL_SLASH_PATTERN.test(recipeSlug)) continue;
    if (skill.slug !== recipeSlug) continue;
    if (ORG_BUILT_IN_SLUGS.has(recipeSlug) || seen.has(recipeSlug)) continue;
    seen.add(recipeSlug);
    next.push({
      id: recipeSlug,
      label: skill.title,
      goal: skill.description,
      workspace: workspaceOf(recipe),
    });
  }
  entries = next;
  emit();
}

/** Load once per workspace; switching workspaces reloads and clears the old set. */
export async function ensureOrgSlashSkillsLoaded(nonprofitId: string): Promise<void> {
  const trimmed = nonprofitId.trim();
  if (trimmed.length === 0 || loadedForNonprofit === trimmed) return;
  if (loadedForNonprofit !== null) {
    entries = [];
    emit();
  }
  await refreshOrgSlashSkills(trimmed);
}
