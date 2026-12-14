-- Restore the 20 anon SELECT grants the public nonprofit profile needs.
--
-- THE PUBLIC PROFILE HAS BEEN DEAD IN PRODUCTION SINCE 2026-08-15.
--
-- Verified live 2026-08-17 on https://mindlight.studio/nonprofit/<id>: the page
-- renders "Organization not found", and the browser console carries
--
--   401  [API ERROR] QUERY nonprofits: permission denied for table nonprofits
--
-- Reproduced against prod as the role itself, which is what makes the cause
-- unambiguous rather than inferred:
--
--   set local role anon;
--   select id, name from public.nonprofits limit 1;                -> 1 row
--   select id, name, theme_color from public.nonprofits limit 1;   -> ERROR:
--     permission denied for table nonprofits
--
-- WHY IT BROKE. 20260815210903_nonprofits_anon_column_allowlist revoked the
-- table-level grant and re-granted exactly the 73 names in PUBLIC_MAP_COLUMNS
-- (src/api/domains/nonprofits.ts). That was the right shape of fix, and it
-- closed a real exposure (anon could read stripe_account_id). What it missed is
-- that PUBLIC_MAP_COLUMNS is the MAP's column set, not the public surface. The
-- profile sheet reads a different, partly disjoint list, NONPROFIT_PUBLIC_COLUMNS
-- in fetchDiscoveryProfile.ts, and 20 of its names fell outside the re-grant.
--
-- Postgres denies the WHOLE statement when any single selected column is
-- ungranted, so the effect was not a missing field. It was every public
-- nonprofit profile, for every organization, returning an error. The map kept
-- working throughout because it reads public_map_items, which is why this
-- survived two days unnoticed.
--
-- WHAT IS BEING RE-GRANTED, and why each is public. No PII, no credentials, no
-- donor data, nothing the 2026-08-15 cell deliberately closed:
--
--   Form 990 financial summary, already rendered in the profile's transparency
--   section and already public record. annual_revenue was re-granted on 08-15
--   while annual_expenses was not, which is the clearest single sign this was an
--   oversight rather than a decision:
--     annual_expenses, program_expense_percent, admin_expense_percent,
--     fundraising_expense_percent, financial_grade, transparency_tier,
--     average_donation
--
--   Presentation, chosen by the organization for its own public page:
--     theme_color, appearance, public_profile_layout, secondary_videos,
--     default_locale, supported_locales
--
--   Public links the profile renders:
--     guidestar_url, nccs_url, blog_url
--
--   Registration identity, siblings of columns already granted (ein,
--   tax_classification and irs_subsection all survived 08-15):
--     ein_norm, irs_classification
--
--   Row metadata, non-sensitive:
--     created_at, last_enriched_at
--
-- STILL REVOKED, deliberately, and this migration must not widen them:
-- stripe_account_id, stripe_customer_id, executive_director_email,
-- outreach_notes, pending_owner_id, mailing_address, postal_code, and the other
-- 86 columns outside both lists.
--
-- No explicit begin/commit: the runner owns the transaction boundary. A file
-- that issues its own commit ends that wrapper, which is how a dry run reached
-- prod for real on 2026-08-15.

grant select (
  -- Form 990 financial summary
  annual_expenses,
  program_expense_percent,
  admin_expense_percent,
  fundraising_expense_percent,
  financial_grade,
  transparency_tier,
  average_donation,
  -- presentation the organization controls
  theme_color,
  appearance,
  public_profile_layout,
  secondary_videos,
  default_locale,
  supported_locales,
  -- public links
  guidestar_url,
  nccs_url,
  blog_url,
  -- registration identity
  ein_norm,
  irs_classification,
  -- row metadata
  created_at,
  last_enriched_at
) on public.nonprofits to anon;

-- Prove it inside the same transaction, by doing the thing that was failing.
-- A count of grants would pass while the query still errored; actually reading
-- as anon is the only check that reproduces the outage's shape.
do $$
declare
  probe record;
  missing text;
begin
  select string_agg(c.column_name, ', ' order by c.column_name) into missing
  from (values
    ('annual_expenses'),('program_expense_percent'),('admin_expense_percent'),
    ('fundraising_expense_percent'),('financial_grade'),('transparency_tier'),
    ('average_donation'),('theme_color'),('appearance'),('public_profile_layout'),
    ('secondary_videos'),('default_locale'),('supported_locales'),('guidestar_url'),
    ('nccs_url'),('blog_url'),('ein_norm'),('irs_classification'),
    ('created_at'),('last_enriched_at')
  ) as c(column_name)
  where not has_column_privilege('anon', 'public.nonprofits', c.column_name, 'SELECT');

  if missing is not null then
    raise exception 'grant did not take for: %', missing;
  end if;

  -- The end-to-end shape: a real anon read of the columns that were failing.
  set local role anon;
  select id, theme_color, appearance, public_profile_layout, annual_expenses
    into probe
    from public.nonprofits
   limit 1;
  reset role;
end $$;
