/**
 * @module api/domains/orgBrand
 *
 * The org's stored brand kit, read for document rendering.
 *
 * These five columns have been on `nonprofits` and well populated for a long
 * time (85 of 85 orgs carry a `theme_color`, 56 carry a `logo_url`), and until
 * artifacts arrived nothing outside the public Discovery Map profile consumed
 * them. A composed board report came out in platform defaults while the org had
 * already told us its colour, its typefaces and its mark.
 *
 * Rides the user-session client. `nonprofits` is publicly readable for the map,
 * so there is no tenancy argument to make here; this exists as its own domain
 * because it is a distinct projection with a distinct consumer, not because it
 * needs different privileges.
 *
 * The select string is a LITERAL, per the `@api` contract: supabase-js parses it
 * at the type level, so a computed string widens the row type and stops catching
 * a column that does not exist.
 *
 * Nothing here throws. Callers destructure and check `error`.
 */

import api from '@api/client';

/**
 * The raw brand columns.
 *
 * `appearance` stays `unknown` on purpose. It is org-writable jsonb and has been
 * observed empty, absent and partial; `parseAppearance` in
 * `@features/discovery-public` is the one place that decides what a valid bag
 * looks like, and typing it here would be a second, weaker opinion.
 */
export interface OrgBrand {
  id: string;
  name: string;
  logoUrl: string | null;
  themeColor: string | null;
  appearance: unknown;
  /**
   * Present in the schema and deliberately not consumed yet. A PDF of an org's
   * brand book is not something a renderer can act on, and pretending otherwise
   * would be the kind of claim `security-truth.md` is about. Zero of 85 orgs
   * have set it.
   */
  brandGuidelinesUrl: string | null;
}

const BRAND_COLUMNS = 'id, name, logo_url, theme_color, appearance, brand_guidelines_url';

interface BrandRow {
  id: string;
  name: string | null;
  logo_url: string | null;
  theme_color: string | null;
  appearance: unknown;
  brand_guidelines_url: string | null;
}

function toBrand(row: unknown): OrgBrand | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as BrandRow;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : '',
    logoUrl: r.logo_url ?? null,
    themeColor: r.theme_color ?? null,
    appearance: r.appearance ?? null,
    brandGuidelinesUrl: r.brand_guidelines_url ?? null,
  };
}

export const orgBrandApi = {
  /** One org's brand kit. Null when the org does not exist or is not visible. */
  get: async (nonprofitId: string): Promise<{ data: OrgBrand | null; error: unknown | null }> => {
    const result = await api.supabase
      .from('nonprofits')
      .select(BRAND_COLUMNS)
      .eq('id', nonprofitId)
      .maybeSingle();
    if (result.error) return { data: null, error: result.error };
    return { data: toBrand(result.data), error: null };
  },
};
