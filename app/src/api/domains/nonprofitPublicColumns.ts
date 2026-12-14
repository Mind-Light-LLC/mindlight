import api from '@api/client';

/**
 * The column allowlist the PUBLIC map and homepage read from `nonprofits_public`,
 * the projection view (repointed from the base table 2026-10-05, because the
 * signed-in SELECT policy on `nonprofits` narrows to the caller's own orgs, and a
 * narrowed read returns zero rows rather than an error). Every name here must be
 * a column of that view; nonprofits.publicColumns.test.ts pins it.
 *
 * Split out of `nonprofits.ts` on 2026-08-20. That file crossed the 300
 * effective-line target when a repo-wide prettier pass expanded this array from
 * packed lines to one column per line, which tripped the lint ratchet and
 * refused a production land. The list is DATA, and the surrounding module is
 * data access, so the seam was already there.
 *
 * Kept as its own module rather than inlined anywhere: the comment below is the
 * verification record for every name in it, and that record is the reason the
 * list is safe to hand to `select=`.
 */

/**
 * Columns the PUBLIC map and homepage may read. Named explicitly because this query
 * previously ran `select=*`, shipping all 177 columns of `public.nonprofits` to
 * every anonymous browser.
 *
 * Every consumer of this fetch is a public surface (AppContent, DiscoveryMapShell,
 * Homepage, and usePublicMapFeed's fallback). An authenticated surface that needs
 * more than this belongs on its own query, per DATA_CONTRACT.md.
 *
 * WHERE THE LINE IS DRAWN, and why it is not simply "everything sensitive":
 *
 *   Excluded, credential or person-level. This is the actual exposure:
 *     stripe_account_id, stripe_customer_id, executive_director_email
 *
 *   Excluded, internal operating state a donor has no business receiving:
 *     intake_data, agent_memory, claim_details, ai_policy, module_config,
 *     team_settings, org_chart, appearance, data_sources, outreach_*, embeddings
 *
 *   INCLUDED although it looks sensitive, because a live public feature reads it:
 *     contact_email / email -- the organization's published address, rendered by
 *       resolvePrimaryContact in the public profile sheet.
 *     plan_type -- the public map treats verified_partner as a public badge.
 *     Phone is not public. contact_phone and phone are not on nonprofits_public.
 *     owner_id -- drives the "claim this organization" CTA via
 *       useDiscoveryProfileSheetLogic and previewProfileModel's Boolean(np.owner_id).
 *       Dropping it silently removes the claim flow. It is a profile UUID rather
 *       than an identifier a reader can resolve, but it still links an org to an
 *       auth user, and the right fix is a derived is_claimed boolean rather than
 *       shipping the UUID. That needs a migration, so it is its own cell.
 *
 * All names verified against `information_schema.columns` on 2026-08-05. Four
 * fields the transform reads do NOT exist on the table and are therefore absent
 * here: `address` (it is `mailing_address`), `is_verified` (it is
 * `verification_status`), `organization_type`, and `x_url` (it is `twitter_url`).
 * Under `select=*` they silently resolved to undefined; naming one would 400 the
 * whole page.
 */
export const PUBLIC_MAP_COLUMNS = [
  'id',
  'name',
  'category',
  'description',
  'mission_statement',
  'tagline',
  'location',
  'city',
  'state',
  'country',
  'county',
  'latitude',
  'longitude',
  'logo_url',
  'website_url',
  'donation_url',
  'video_url',
  'instagram_url',
  'twitter_url',
  'linkedin_url',
  'facebook_url',
  'youtube_url',
  'founded_year',
  'review',
  'issue',
  'solution',
  'executive_director_name',
  'executive_director_image_url',
  'executive_director_quote',
  'ein',
  'ntee_code',
  'subsection',
  'tax_classification',
  'irs_subsection',
  'status',
  'is_priority',
  'random_weight',
  'quality_score',
  'quality_tier',
  'trust_score',
  'discovery_tags',
  'ai_impact_summary',
  'revenue',
  'annual_revenue',
  'expenses',
  'assets',
  'liabilities',
  'total_assets',
  'estimated_budget_tier',
  'estimated_staff_tier',
  'operating_scale',
  'service_geography',
  'plan_type',
  'verification_status',
  'hero_image_url',
  'impact_item_name',
  'impact_item_cost',
  'gallery_images',
  'mission_images',
  'social_accounts',
  'active_campaigns',
  'total_donations_received',
  'donation_count',
  // Aliased: the view derives can_accept_gifts and never ships charges_enabled.
  'charges_enabled:can_accept_gifts',
  'is_pending_claim',
  'slug',
  'is_hidden',
  // Read by live public features; see the note above before removing any of these.
  'contact_email',
  'email',
  // Aliased: the view ships is_claimed, never the owner's profile UUID. Readers
  // that only test truthiness (Boolean(np.owner_id), !!item.owner_id) keep working.
  // A reader that requires a STRING owner_id reads it as unclaimed; see
  // .claude/plans/gate2-np-repoint/REPOINT.md for the two known ones.
  'owner_id:is_claimed',
].join(',');

/** The projection every cross-org (public) read of an organization goes through. */
export const NONPROFITS_PUBLIC_VIEW = 'nonprofits_public';

type NonprofitQueryBuilder = Parameters<typeof api.query>[1];
type NonprofitQueryResult = Awaited<ReturnType<typeof api.query>>;

function isEmptyRead(data: unknown): boolean {
  return data == null || (Array.isArray(data) && data.length === 0);
}

/**
 * Read one organization by id, slug or EIN through the projection first, then the
 * base table when the projection has no row.
 *
 * Why the second read exists: the view lists `status = 'active'` orgs only, so an
 * org still in `pending_review` is absent from it. A join, intake or verification
 * lookup that targets such an org by key must not lose it silently. The base table
 * still returns it to the org's own people (and, until the anon cutover, to anon);
 * anyone else gets the same empty answer the view gave. The builders must name only
 * columns that exist under the same name on both relations (no `owner_id:is_claimed`
 * alias on the base table), which is why the base builder can differ.
 */
export async function queryNonprofitPublicFirst(
  viewBuilder: NonprofitQueryBuilder,
  baseBuilder: NonprofitQueryBuilder = viewBuilder,
): Promise<NonprofitQueryResult> {
  const viewRead = await api.query(NONPROFITS_PUBLIC_VIEW, viewBuilder);
  if (!viewRead.error && !isEmptyRead(viewRead.data)) return viewRead;
  const baseRead = await api.query('nonprofits', baseBuilder);
  if (!baseRead.error && !isEmptyRead(baseRead.data)) return baseRead;
  return viewRead.error ? baseRead : viewRead;
}
