-- 20261123022027_nonprofits_public_publication_guard.sql
--
-- Allocated by: npm run migrations:new -- nonprofits_public_publication_guard
-- Not applied by the cell that added this file. Do not db push.
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-absorb-db-anon-locks/schema-attestation.md
--   .claude/plans/2026-11-22-absorb-db-anon-locks/security-attestation.md
--
-- WHAT IS WRONG
-- public.nonprofits_public is a security_invoker=false view with SELECT granted
-- to anon. On staging (uwsgewhjjedsrkgtllml) the live definition has no WHERE,
-- so the view returns hidden and inactive organizations. That bypasses
-- reveal_hidden_nonprofit, which is supposed to be the only way a search code
-- reveals a hidden organization.
--
-- Prod (zdcbqrqriawuutsbambd, re-verified live 2026-11-22) already ends with
--   WHERE ((status = 'active'::text) AND (is_hidden IS NOT TRUE))
-- and is not missing this filter. Staging has no supabase_migrations ledger.
-- Prod's ledger records 20260806052347 through 20261110192503. The live objects
-- match those files: staging is the 86-column 20260806052347 projection, prod
-- is the 103-column 20261110192503 projection.
--
-- WHY security_invoker STAYS FALSE
-- The view computes is_claimed, claim_pending, and can_accept_gifts from
-- owner_id, pending_owner_id, charges_enabled, and stripe_account_id, and it
-- does not output those columns. Invoker mode would require the caller to be
-- able to read them. Anon RLS also does not apply to a security definer view,
-- so the row rule has to live in this view.
--
-- COLUMN LIST
-- CREATE OR REPLACE keeps whatever columns the target already has.
--   staging: 86 columns, no WHERE. The predicate is appended.
--   prod: 103 columns, predicate already present. The select list is not rewritten.
-- Prod's 17 columns past the staging list are named by public map and profile
-- selects (trust_score, total_assets, social_accounts, active_campaigns,
-- total_donations_received, donation_count, is_pending_claim, is_hidden,
-- plan_type, contact_email, email, appearance, public_profile_layout,
-- tax_form_990_url, annual_report_url, compliance_990_url,
-- people_served_annually). Dropping one of them 400s that request. This
-- migration does not add or drop columns. contact_phone and phone are not on
-- either live view.
--
-- WRITES
-- Staging grants anon and authenticated INSERT, UPDATE, DELETE, TRUNCATE,
-- REFERENCES, and TRIGGER on the view, and information_schema.views reports
-- it insertable. A security definer view writes as the owner and skips RLS.
-- Those write verbs are revoked. SELECT stays. Prod anon already lacks INSERT.
-- service_role is left as it is.
--
-- APPLY
-- One database at a time, by a person, then run the verification queries at
-- the bottom. Do not count rows inside this file: a full scan of prod.nonprofits
-- has timed out.
--
-- ROLLBACK
-- Prod: this file does not replace the view body. Leave the write revoke in
-- place. Re-granting INSERT, UPDATE, or DELETE on the view is the hole.
-- Staging, only if the column count is still 86: take pg_get_viewdef, remove
-- the single trailing WHERE this file appended, and CREATE OR REPLACE the view
-- WITH (security_invoker = false) as that select. Do not run that statement on
-- a 103-column database. It would try to drop columns and Postgres will refuse,
-- which is the safe failure. Do not restore the write grants.
--
-- Idempotent and transactional. No em dashes.

begin;

set local search_path to public;

do $migration$
declare
  v_def text;
  v_options text[];
  v_before int;
  v_after int;
begin
  select c.reloptions
    into v_options
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = 'nonprofits_public'
     and c.relkind = 'v';

  if v_options is null and not exists (
    select 1
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = 'nonprofits_public'
       and c.relkind = 'v'
  ) then
    raise exception 'public.nonprofits_public does not exist';
  end if;

  if 'security_invoker=true' = any(coalesce(v_options, array[]::text[])) then
    raise exception 'nonprofits_public is security_invoker; refusing to rewrite it';
  end if;

  v_def := pg_get_viewdef('public.nonprofits_public'::regclass, true);
  select count(*)
    into v_before
    from pg_attribute
   where attrelid = 'public.nonprofits_public'::regclass
     and attnum > 0
     and not attisdropped;

  if v_def ~* '\mstatus[[:space:]]*=[[:space:]]*''active'''
     and v_def ~* '\mis_hidden[[:space:]]+is[[:space:]]+not[[:space:]]+true' then
    raise notice
      'nonprofits_public already returns only active, non-hidden rows (% columns). Select list unchanged.',
      v_before;
  else
    v_def := regexp_replace(v_def, '[[:space:]]*;[[:space:]]*$', '');
    if v_def ~ ';' then
      raise exception 'nonprofits_public definition contains a semicolon; refusing to rewrite';
    end if;
    if v_def ~* '\mwhere\M' then
      raise exception 'nonprofits_public has a WHERE this migration will not rewrite';
    end if;
    if v_def !~* 'from[[:space:]]+(public\.)?nonprofits[[:space:]]+n\M' then
      raise exception 'nonprofits_public FROM clause is not alias n';
    end if;

    execute format(
      'create or replace view public.nonprofits_public with (security_invoker = false) as %s where n.status = %L and n.is_hidden is not true',
      v_def,
      'active'
    );
  end if;

  select count(*)
    into v_after
    from pg_attribute
   where attrelid = 'public.nonprofits_public'::regclass
     and attnum > 0
     and not attisdropped;

  if v_after <> v_before then
    raise exception 'nonprofits_public column count changed from % to %', v_before, v_after;
  end if;

  if pg_get_viewdef('public.nonprofits_public'::regclass, true)
       !~* '\mstatus[[:space:]]*=[[:space:]]*''active'''
     or pg_get_viewdef('public.nonprofits_public'::regclass, true)
       !~* '\mis_hidden[[:space:]]+is[[:space:]]+not[[:space:]]+true' then
    raise exception 'nonprofits_public is still missing the publication predicate';
  end if;
end
$migration$;

revoke all privileges on public.nonprofits_public from public, anon, authenticated;
grant select on public.nonprofits_public to anon, authenticated;

comment on view public.nonprofits_public is
  'Public projection of public.nonprofits. security_invoker=false so the derived booleans can hide owner_id, pending_owner_id, charges_enabled, and stripe_account_id. Rows are status = active and is_hidden is not true. anon and authenticated have SELECT only.';

do $check$
begin
  if has_table_privilege('anon', 'public.nonprofits_public', 'INSERT')
     or has_table_privilege('anon', 'public.nonprofits_public', 'UPDATE')
     or has_table_privilege('anon', 'public.nonprofits_public', 'DELETE')
     or has_table_privilege('anon', 'public.nonprofits_public', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.nonprofits_public', 'INSERT')
     or has_table_privilege('authenticated', 'public.nonprofits_public', 'UPDATE')
     or has_table_privilege('authenticated', 'public.nonprofits_public', 'DELETE')
     or has_table_privilege('authenticated', 'public.nonprofits_public', 'TRUNCATE')
  then
    raise exception 'a browser role still holds a write verb on nonprofits_public';
  end if;

  if not has_table_privilege('anon', 'public.nonprofits_public', 'SELECT')
     or not has_table_privilege('authenticated', 'public.nonprofits_public', 'SELECT')
  then
    raise exception 'a browser role lost SELECT on nonprofits_public';
  end if;
end
$check$;

commit;

-- Human verification after apply. Catalog only. Do not scan public.nonprofits
-- on prod; those reads have timed out.
--
-- select
--   (pg_get_viewdef('public.nonprofits_public'::regclass, true)
--      ~* '\mstatus[[:space:]]*=[[:space:]]*''active''') as active_guard,
--   (pg_get_viewdef('public.nonprofits_public'::regclass, true)
--      ~* '\mis_hidden[[:space:]]+is[[:space:]]+not[[:space:]]+true') as hidden_guard,
--   (select count(*) from pg_attribute
--     where attrelid = 'public.nonprofits_public'::regclass
--       and attnum > 0 and not attisdropped) as columns,
--   has_table_privilege('anon', 'public.nonprofits_public', 'SELECT') as anon_select,
--   has_table_privilege('anon', 'public.nonprofits_public', 'INSERT') as anon_insert,
--   has_table_privilege('anon', 'public.nonprofits_public', 'UPDATE') as anon_update,
--   has_table_privilege('anon', 'public.nonprofits_public', 'DELETE') as anon_delete;
--
-- Expect active_guard and hidden_guard true, anon_select true, write flags false.
-- Expect columns = 86 on staging and 103 on prod.
