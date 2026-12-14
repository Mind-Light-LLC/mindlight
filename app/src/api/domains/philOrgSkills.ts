/**
 * Phil org skills domain: the client surface over `phil_org_skills` (org-built
 * Phil skill recipes).
 *
 * Reads and lifecycle updates ride the user-session Supabase client, so RLS
 * (org membership via `nonprofit_team`) is the gate; there is deliberately NO
 * create method here, because creation is governed through the phil-v3
 * `skill_builder` approve-to-commit channel (`intelligenceApi.philSkillBuilder`).
 * Deleting is a soft delete (stamps `deleted_at`), matching the Edge loader's
 * `deleted_at is null` filter.
 *
 * The `recipe` jsonb is treated as opaque display data on this surface; the
 * Edge validator is the only authority on its shape. No `any`.
 *
 * `listRoutable` is the composer catalog's read: it MIRRORS the Edge org-skill
 * loader's query in `supabase/functions/phil-v3/lib/orgSkillRecipes.ts` (same
 * table, same `status = 'active'` / `deleted_at is null` filters, same
 * `order_index, created_at` ordering, same `ORG_SKILLS_MAX` limit) and selects
 * the columns the catalog needs to derive the menu token from `recipe.slug`
 * and cross-check it against the row's `slug` column. A drift guard in
 * `philOrgSkillsCatalog.test.ts` pins the two queries together, so the menu's
 * advertised set is the Edge's routable set by construction.
 */

import api from '@api/client';

/** Lifecycle states an org skill row can hold. */
export type PhilOrgSkillStatus = 'draft' | 'active' | 'disabled';

/**
 * Upper bound on org skills the composer catalog advertises per workspace.
 * MIRRORS `ORG_SKILLS_MAX` in
 * `supabase/functions/phil-v3/lib/orgSkillRecipes.ts` (the Edge loader's
 * per-turn cap). The drift guard in `philOrgSkillsCatalog.test.ts` fails the
 * build when the two stop matching, so the menu can never list more tokens
 * than the Edge will route.
 */
export const ORG_SKILLS_MAX = 24;

/** One org-built skill, as the Settings panel and the composer catalog read it. */
export interface PhilOrgSkillSummary {
  id: string;
  /** The `/slug` composer id. */
  slug: string;
  title: string;
  description: string;
  status: PhilOrgSkillStatus;
  /** The stored declarative recipe (opaque here; validated on the Edge). */
  recipe: Record<string, unknown> | null;
  createdAt: string | null;
}

/**
 * One ACTIVE org skill row, as the composer catalog reads it: the columns it
 * needs to derive and cross-check the `/token` (the row `slug` plus the recipe
 * jsonb whose `slug` IS the token) and to label the menu row (`title`,
 * `description`). The `recipe` is opaque here; the Edge validator is the
 * authority on its shape.
 */
export interface PhilOrgRoutableSkill {
  /** The DB column slug; the catalog cross-checks it against `recipe.slug`. */
  slug: string;
  title: string;
  description: string;
  /** The stored recipe jsonb; the catalog reads `slug` + `workspace` off it. */
  recipe: Record<string, unknown> | null;
}

const ORG_SKILL_STATUSES: ReadonlySet<string> = new Set(['draft', 'active', 'disabled']);

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Normalize one raw row; null when required identifiers are missing (fail closed). */
function normalizeOrgSkillRow(raw: unknown): PhilOrgSkillSummary | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = typeof row.id === 'string' && row.id.length > 0 ? row.id : null;
  const slug = typeof row.slug === 'string' && row.slug.length > 0 ? row.slug : null;
  if (!id || !slug) return null;
  const status =
    typeof row.status === 'string' && ORG_SKILL_STATUSES.has(row.status)
      ? (row.status as PhilOrgSkillStatus)
      : 'disabled';
  return {
    id,
    slug,
    title: typeof row.title === 'string' ? row.title : slug,
    description: typeof row.description === 'string' ? row.description : '',
    status,
    recipe: asRecord(row.recipe),
    createdAt: typeof row.created_at === 'string' ? row.created_at : null,
  };
}

/** Normalize one active row for the composer catalog; null when the slug is absent. */
function normalizeRoutableRow(raw: unknown): PhilOrgRoutableSkill | null {
  const row = asRecord(raw);
  if (!row) return null;
  const slug = typeof row.slug === 'string' && row.slug.length > 0 ? row.slug : null;
  if (!slug) return null;
  return {
    slug,
    title: typeof row.title === 'string' ? row.title : slug,
    description: typeof row.description === 'string' ? row.description : '',
    recipe: asRecord(row.recipe),
  };
}

export const philOrgSkillsApi = {
  /** List the org's skills (all statuses, undeleted), newest last. */
  list: async (
    nonprofitId: string,
  ): Promise<{ data: PhilOrgSkillSummary[]; error: unknown | null }> => {
    const result = await api.supabase
      .from('phil_org_skills')
      .select('id, slug, title, description, status, recipe, created_at')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });
    if (result.error) return { data: [], error: result.error };
    const rows = Array.isArray(result.data) ? result.data : [];
    return {
      data: rows.map(normalizeOrgSkillRow).filter((r): r is PhilOrgSkillSummary => r !== null),
      error: null,
    };
  },

  /**
   * List the org's ACTIVE skills exactly as the Edge org-skill loader reads
   * them: same table, same `status = 'active'` / `deleted_at is null` filters,
   * same `order_index, created_at` ordering, and the same `ORG_SKILLS_MAX`
   * cap. The catalog derives the menu `/token` from `recipe.slug` and
   * cross-checks it against `row.slug`, so the advertised set equals the
   * routable set by construction (a drift guard pins the queries together).
   * Selects only the columns the catalog needs; `order_index` rides the
   * ORDER BY but is not returned.
   */
  listRoutable: async (
    nonprofitId: string,
  ): Promise<{ data: PhilOrgRoutableSkill[]; error: unknown | null }> => {
    const result = await api.supabase
      .from('phil_org_skills')
      .select('slug, title, description, recipe')
      .eq('nonprofit_id', nonprofitId)
      .eq('status', 'active')
      .is('deleted_at', null)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(ORG_SKILLS_MAX);
    if (result.error) return { data: [], error: result.error };
    const rows = Array.isArray(result.data) ? result.data : [];
    return {
      data: rows.map(normalizeRoutableRow).filter((r): r is PhilOrgRoutableSkill => r !== null),
      error: null,
    };
  },

  /** Toggle a skill's lifecycle status (RLS: org members only). */
  setStatus: async (
    id: string,
    status: PhilOrgSkillStatus,
  ): Promise<{ ok: boolean; error: unknown | null }> => {
    const result = await api.supabase.from('phil_org_skills').update({ status }).eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },

  /** Soft-delete a skill (stamps `deleted_at`; the Edge loader ignores it from then on). */
  remove: async (id: string): Promise<{ ok: boolean; error: unknown | null }> => {
    const result = await api.supabase
      .from('phil_org_skills')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },
};
