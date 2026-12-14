-- Grant anon SELECT on the four transparency columns the public profile needs.
--
-- WHAT THIS UNLOCKS. The Discovery Map profile gained a Transparency block:
-- where the money goes, who the organization reaches, and the filings behind
-- both. Nine of its inputs (program/admin/fundraising expense percent, annual
-- revenue and expenses, impact item and cost, guidestar_url, nccs_url) have
-- been anon-readable since 20260624213029 and were simply never rendered. Four
-- were not, and they are the ones a visitor most wants:
--
--   tax_form_990_url          the annual return every US public charity files
--   compliance_990_url        the same document, under the older column name
--   annual_report_url         the organization's own report for the year
--   people_served_annually    the reach figure it publishes about itself
--
-- WHY EACH IS SAFE TO PUBLISH. A Form 990 is public record by statute, and its
-- siblings guidestar_url and nccs_url (links to the same filings on independent
-- registries) have been anon-readable for two months. An annual report is a
-- document an organization publishes in order to be read. People served is an
-- impact number of the kind organizations print on their own home pages. None
-- of the four is PII, a credential, donor data, or an internal score.
--
-- WHAT IS NOT BEING GRANTED, and must not be added here later:
-- financial_grade ("Auto-calculated grade based on expense ratios (A+ to F)")
-- and transparency_tier ("AI-estimated transparency level") are already granted
-- but are deliberately NOT rendered - see transparencyModel.ts. They are our
-- judgement of an organization rather than its own disclosure, and publishing
-- them is a product decision nobody has made.
--
-- NO DATA IS EXPOSED BY THIS MIGRATION TODAY. Introspected 2026-08-26 against
-- prod, across all 630 rows: tax_form_990_url 0 populated, annual_report_url 0,
-- people_served_annually 0. Every value these columns will ever hold will be
-- typed by an organization into its own public profile editor, into a block
-- that is OFF by default (resolveProfileLayout joins a newly catalogued block
-- off, so no existing profile publishes it without opting in).
--
-- THE CODE DOES NOT DEPEND ON THIS LANDING FIRST. PostgREST rejects the whole
-- request when any named column is ungranted, which is how every public profile
-- went down for two days in August (see 20260817154304). So the reader does not
-- add these to its main select: fetchDiscoveryProfile asks for them in a
-- SEPARATE query that fails soft. Before this migration the block renders
-- without documents; after it they appear; no ordering of the two can break a
-- page.
--
-- Additive. No table, column, policy or row is created, altered or removed.
--
-- No explicit begin/commit: the runner owns the transaction boundary. A file
-- that issues its own commit ends that wrapper, which is how a dry run reached
-- prod for real on 2026-08-15.

grant select (
  tax_form_990_url,
  compliance_990_url,
  annual_report_url,
  people_served_annually
) on public.nonprofits to anon;

-- Prove it by doing the thing that was failing, as the role itself. A count of
-- grants would pass while the read still errored.
do $$
declare
  probe record;
  missing text;
begin
  select string_agg(c.column_name, ', ' order by c.column_name) into missing
  from (values
    ('tax_form_990_url'),('compliance_990_url'),
    ('annual_report_url'),('people_served_annually')
  ) as c(column_name)
  where not has_column_privilege('anon', 'public.nonprofits', c.column_name, 'SELECT');

  if missing is not null then
    raise exception 'grant did not take for: %', missing;
  end if;

  set local role anon;
  select id, tax_form_990_url, annual_report_url, people_served_annually
    into probe
    from public.nonprofits
   limit 1;
  reset role;
end $$;
