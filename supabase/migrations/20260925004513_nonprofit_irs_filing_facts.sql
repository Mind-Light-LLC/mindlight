-- 20260925004513_nonprofit_irs_filing_facts.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_irs_filing_facts
--
-- WHAT: one new read-only function, public.get_nonprofit_irs_filing_facts(text).
-- It returns three fields of the organization's newest IRS Business Master File
-- row (ACCT_PD, FILING_REQ_CD, PF_FILING_REQ_CD) to a member of that
-- organization. Additive: no table, column, policy or grant is changed.
--
-- WHY (CMP-1, CMP-3, 2026-09-24). The compliance engine took the fiscal year
-- from nonprofits.fiscal_year_start_month, whose DEFAULT is 1 and which read 1
-- on 630 of 630 real rows; 134 of the 374 orgs with a BMF row carry a different
-- ACCT_PD, so a September year end was told "due May 15" instead of Feb 15.
-- Churches (FILING_REQ_CD 06) and religious organizations (13) were handed a
-- Form 990 deadline the IRS says they do not have. Phil's Edge reader reads
-- nonprofits_bmf_raw with the service role; the Compliance tab runs in the
-- browser, where that table is RLS-on with no policy and every grant revoked
-- (20260622140000). This function is the narrow door for the same three fields,
-- so the tab and Phil reach the same verdict.
--
-- ACCESS: SECURITY DEFINER with an empty search_path, so it can read the BMF
-- table, and it returns a row only when the caller can reach the organization:
-- platform admin or active teammate (can_access_nonprofit_id), the owner, or an
-- active nonprofit_admins row. Anyone else gets zero rows, never an error that
-- confirms the org exists. EXECUTE is revoked from PUBLIC and anon, because a
-- new function is born granted to PUBLIC. The data is the IRS's public extract,
-- so the gate is least privilege, not secrecy.
--
-- DEPLOY: apply before the web code that calls it reaches production. Until
-- then the RPC errors, the tab falls back to the workspace setting and says so
-- in the evidence line, which is the pre-fix behaviour, labelled.

create or replace function public.get_nonprofit_irs_filing_facts(p_nonprofit_id text)
returns table (
  acct_pd text,
  filing_req_cd text,
  pf_filing_req_cd text,
  snapshot_date date
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.payload ->> 'ACCT_PD',
    b.payload ->> 'FILING_REQ_CD',
    b.payload ->> 'PF_FILING_REQ_CD',
    b.snapshot_date
  from public.nonprofits n
  join public.nonprofits_bmf_raw b on b.ein_norm = n.ein_norm
  where n.id = p_nonprofit_id
    and n.ein_norm ~ '^[0-9]{9}$'
    and (
      public.can_access_nonprofit_id(p_nonprofit_id)
      or n.owner_id = (select auth.uid())
      or exists (
        select 1
        from public.nonprofit_admins a
        where a.nonprofit_id = p_nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
      )
    )
  order by b.snapshot_date desc
  limit 1;
$$;

comment on function public.get_nonprofit_irs_filing_facts(text) is
  'CMP-1/CMP-3: the IRS BMF accounting period and filing requirement codes for one org, to its members only. Read by the Compliance tab (verificationPublicApi.getIrsFilingFacts).';

revoke all on function public.get_nonprofit_irs_filing_facts(text) from public;
revoke all on function public.get_nonprofit_irs_filing_facts(text) from anon;
grant execute on function public.get_nonprofit_irs_filing_facts(text) to authenticated, service_role;
