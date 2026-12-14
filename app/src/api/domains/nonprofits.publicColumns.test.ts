import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { PUBLIC_MAP_COLUMNS } from './nonprofits';

/**
 * The public map fetch used to run `select=*`, shipping all 177 columns of
 * public.nonprofits to every anonymous browser. These tests pin the narrowed list
 * so a future edit cannot quietly widen it back.
 */
const cols = PUBLIC_MAP_COLUMNS.split(',');

describe('PUBLIC_MAP_COLUMNS', () => {
  it('never ships a credential or a person-level identifier', () => {
    const forbidden = ['stripe_account_id', 'stripe_customer_id', 'executive_director_email'];
    for (const f of forbidden) {
      expect(cols, `${f} would reach anonymous browsers`).not.toContain(f);
    }
  });

  it('never ships internal operating state', () => {
    const forbidden = [
      'intake_data',
      'agent_memory',
      'claim_details',
      'ai_policy',
      'module_config',
      'team_settings',
      'org_chart',
      'appearance',
      'data_sources',
      'outreach_notes',
      'outreach_status',
      'outreach_step',
      'embedding',
      'embedding_v3',
      'mission_embedding',
      'embedding_metadata',
      'pending_owner_id',
    ];
    for (const f of forbidden) {
      expect(cols, `${f} would reach anonymous browsers`).not.toContain(f);
    }
  });

  it('does not name a column that does not exist on the table', () => {
    // Verified against information_schema.columns on 2026-08-05. PostgREST rejects
    // the whole page for one unknown column, so a phantom here is a hard outage
    // rather than an undefined field.
    const phantoms = ['address', 'is_verified', 'organization_type', 'x_url'];
    for (const p of phantoms) {
      expect(cols, `${p} does not exist on public.nonprofits`).not.toContain(p);
    }
  });

  it('keeps the columns live public features actually read', () => {
    // Removing any of these silently breaks a shipped surface: the profile sheet's
    // contact block, and the claim CTA.
    for (const required of [
      'id',
      'name',
      'latitude',
      'longitude',
      'operating_scale',
      'category',
      'logo_url',
      'verification_status',
      'plan_type',
      'contact_email',
      // aliased onto the projection's derived boolean; the claim CTA tests truthiness
      'owner_id:is_claimed',
      'charges_enabled:can_accept_gifts',
    ]) {
      expect(cols).toContain(required);
    }
  });

  it('is materially narrower than the 177-column table', () => {
    expect(cols.length).toBeLessThan(90);
    expect(cols.length).toBeGreaterThan(50);
  });

  it('has no duplicates and no whitespace', () => {
    expect(new Set(cols).size).toBe(cols.length);
    for (const c of cols) expect(c).toBe(c.trim());
  });
});

/**
 * Every column of `public.nonprofits_public` once the companion migration is applied:
 * the 86 original columns plus the 19 appended ones. PostgREST rejects the WHOLE
 * request when one selected column is not on the relation, and the cross-org reads
 * below moved onto this view on 2026-10-05, so a name outside this list is an outage
 * of the public map, the profile page or onboarding search rather than a missing field.
 */
const VIEW_COLUMNS = new Set(
  (
    'id,name,slug,category,ntee_code,subsection,description,issue,solution,tagline,' +
    'mission_statement,ai_impact_summary,map_sidebar_summary,review,discovery_tags,' +
    'alternative_tags,ein,ein_norm,tax_classification,irs_subsection,irs_classification,' +
    'location,city,state,country,county,service_area,service_geography,latitude,longitude,' +
    'operating_scale,jurisdiction_code,jurisdiction_tier,default_locale,supported_locales,' +
    'logo_url,hero_image_url,theme_color,video_url,secondary_videos,gallery_images,' +
    'mission_images,website_url,donation_url,guidestar_url,nccs_url,instagram_url,' +
    'facebook_url,twitter_url,linkedin_url,youtube_url,blog_url,annual_revenue,' +
    'annual_expenses,revenue,expenses,assets,liabilities,program_expense_percent,' +
    'admin_expense_percent,fundraising_expense_percent,financial_grade,transparency_tier,' +
    'estimated_budget_tier,estimated_staff_tier,impact_item_name,impact_item_cost,' +
    'average_donation,allow_donations,giving_rail,executive_director_name,' +
    'executive_director_image_url,executive_director_quote,status,verification_status,' +
    'is_priority,quality_score,quality_tier,random_weight,founded_year,' +
    'public_context_enabled,created_at,last_enriched_at,is_claimed,claim_pending,' +
    'can_accept_gifts,' +
    // appended 19
    'trust_score,total_assets,social_accounts,active_campaigns,total_donations_received,' +
    'donation_count,is_pending_claim,is_hidden,plan_type,contact_email,email,' +
    'appearance,public_profile_layout,tax_form_990_url,' +
    'annual_report_url,compliance_990_url,people_served_annually'
  ).split(','),
);

/** The view column each select entry reads (`alias:column` reads `column`). */
function viewColumnsOf(select: string): string[] {
  return select
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => entry.split(':').pop() ?? entry);
}

const source = (relPath: string) => readFileSync(join(process.cwd(), relPath), 'utf8');

/** A `const NAME = '...'` string literal from a module that does not export it. */
function constString(relPath: string, name: string): string {
  const match = source(relPath).match(new RegExp(`const ${name} =\\s*'([^']+)'`));
  if (!match) throw new Error(`${name} not found in ${relPath}`);
  return match[1];
}

const PROFILE =
  'src/features/discovery-public/DiscoveryProfileSheet/hooks/fetchDiscoveryProfile.ts';
const SEARCH = 'src/lib/nonprofitFederatedSearch.ts';

/** Every select list handed to nonprofits_public, keyed by where it lives. */
const VIEW_SELECTS: Array<[string, string]> = [
  ['PUBLIC_MAP_COLUMNS', PUBLIC_MAP_COLUMNS],
  ['profile NONPROFIT_PUBLIC_COLUMNS', constString(PROFILE, 'NONPROFIT_PUBLIC_COLUMNS')],
  [
    'profile NONPROFIT_EXTENDED_COLUMNS',
    `id,${constString(PROFILE, 'NONPROFIT_EXTENDED_COLUMNS')}`,
  ],
  ['profile route id lookup', 'id, status, is_hidden'],
  ['profile route slug lookup', 'id, name, status, is_hidden'],
  ['search MINDLIGHT_SELECT', constString(SEARCH, 'MINDLIGHT_SELECT')],
  ['verification EIN stub', 'id, name, logo_url, ein'],
  ['intake joining org', 'id, name, logo_url'],
  ['count-only reads', 'id'],
];

describe('selects against the nonprofits_public projection', () => {
  it('has the 103 columns the companion migration defines', () => {
    expect(VIEW_COLUMNS.size).toBe(103);
  });

  it.each(VIEW_SELECTS)('%s names only columns the view has', (_label, select) => {
    const missing = viewColumnsOf(select).filter((c) => !VIEW_COLUMNS.has(c));
    expect(missing, `not on nonprofits_public: ${missing.join(', ')}`).toEqual([]);
  });

  it('never asks the view for the owner UUID or the Stripe flag by their base names', () => {
    for (const [label, select] of VIEW_SELECTS) {
      const bare = select.split(',').map((e) => e.trim());
      expect(bare, label).not.toContain('owner_id');
      expect(bare, label).not.toContain('charges_enabled');
    }
  });

  it('keeps the pinned literal selects in their source files', () => {
    const profile = source(PROFILE);
    expect(profile).toContain("'id, status, is_hidden'");
    expect(profile).toContain("'id, name, status, is_hidden'");
    expect(source('src/api/domains/verificationPublic.ts')).toContain("'id, name, logo_url, ein'");
    expect(source('src/api/domains/nonprofitIntake.ts')).toContain("'id, name, logo_url'");
  });

  it('public surfaces no longer read the base table directly', () => {
    // A signed-in read of another org from the base table returns zero rows once the
    // SELECT policy narrows, with no error. The only base-table reads left in these
    // files go through queryNonprofitPublicFirst, after the view.
    for (const rel of [
      PROFILE,
      SEARCH,
      'src/api/domains/nonprofitsMapFeed.ts',
      'src/api/domains/verificationPublic.ts',
      'src/api/domains/nonprofitIntake.ts',
    ]) {
      expect(source(rel), rel).not.toMatch(/api\.query\(\s*'nonprofits'|from\('nonprofits'\)/);
    }
  });
});
