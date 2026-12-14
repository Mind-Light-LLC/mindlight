-- 20260805005208_sec02_authed_definer_usage_counters_authz.sql
--
-- Allocated by: npm run migrations:new -- sec02_authed_definer_usage_counters_authz
--
-- SEC-02. Two quota-counter SECURITY DEFINER functions are executable by
-- `authenticated`, are NOT executable by `anon`, and contain no authorization
-- check. Introspected on prod 2026-08-04:
--
--   public.track_file_upload(uuid, bigint)   acl: authenticated=X
--   public.track_pdf_export(uuid, text)      acl: authenticated=X
--
-- Both take the organisation id as a PARAMETER and upsert straight into
-- public.nonprofit_agent_usage with it. That table carries the plan quota
-- counters: file_uploads_count, storage_bytes, pdf_exports_count,
-- pdf_exports_monthly.
--
-- WHAT THE DEFINER BYPASS BUYS AN ATTACKER. public.nonprofit_agent_usage has
-- RLS enabled and exactly ONE policy, a SELECT for team members:
--
--   "Team can view agent usage." SELECT
--     USING (nonprofit_id IN (select nonprofit_id from nonprofit_team
--                             where profile_id = auth.uid()))
--
-- There is no INSERT policy and no UPDATE policy, so under RLS every write to
-- this table is denied to `authenticated`. The definer escalation is the ONLY
-- thing that makes these writes possible, and it makes them possible against
-- any row. So any signed-up user can drive an arbitrary organisation's upload,
-- storage and PDF-export counters to any value, using an id read off the public
-- discovery map. That is a quota-exhaustion denial of service against another
-- tenant: the victim's product stops letting them upload files or export PDFs
-- and nothing in the trail says why.
--
-- Not hypothetical reachability. src/api/domains/analytics.ts:41 and :47 call
-- both RPCs from the browser with a caller-supplied id, via
-- src/lib/usageTracker.ts.
--
-- THE FIX, AND WHICH INPUT IT VALIDATES. `np_id` is validated against the
-- caller's ACTIVE membership of that organisation before either write. Nothing
-- else changes: same signature, same columns, same upsert, same monthly-reset
-- arithmetic.
--
-- WHY THE MEMBERSHIP TEST IS INLINE RATHER THAN public.check_nonprofit_access,
-- which is the helper the SEC-02 detector greps for. That helper weights four
-- role names (owner, admin, editor, viewer) and sends every other role to
-- `ELSE 0`, below even the 'viewer' floor. Live public.nonprofit_team is
-- admin/active 4, executive_director/active 2, staff/active 1, so three of the
-- seven active members would fail it and would silently stop having their
-- uploads counted. Recording usage is not a privileged action; every active
-- member generates it. So the predicate is role-agnostic and written out. It
-- names auth.uid(), which is what the detector looks for.
--
-- A TYPE MISMATCH IS CARRIED FORWARD DELIBERATELY, NOT FIXED HERE. Both
-- functions declare `np_id uuid` while public.nonprofit_agent_usage.nonprofit_id
-- is `text` and public.nonprofits.id is `text`. Five of six live organisations
-- carry a uuid-shaped id and two of the three live usage rows are uuid-shaped,
-- so the pair works today by assignment cast, but an organisation with a
-- non-uuid slug id (one exists) cannot be tracked at all: PostgREST rejects the
-- argument before the function runs. Widening the parameter to `text` is a
-- signature change, so a new overload, a types regeneration and a client
-- change, which is a separate unit of work and is not smuggled into a security
-- fix. The cast below is explicit so the comparison is unambiguous.
--
-- VERB COVERAGE: one verb, EXECUTE. Both raises sit before the only write each
-- function performs; no branch reaches the upsert unguarded.
--
-- COMPOSITION. This fix rests on no layer it cannot see. It reads
-- public.nonprofit_team and public.nonprofits directly as the definer, so RLS
-- on those tables is not part of the claim. The single external dependency is
-- auth.uid() resolving from the verified JWT, the same property every RLS
-- policy on this database already rests on.
--
-- Not destructive: two CREATE OR REPLACE, no signature change, no data touched,
-- no grant changed. src/types/supabase.ts is unaffected.

-- ── track_file_upload ────────────────────────────────────────────────────────
create or replace function public.track_file_upload(
  np_id uuid,
  file_bytes bigint default 0
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_np text;
begin
  -- Its own statement, not a conjunct. A null test folded into a larger AND is
  -- the SEC-04 shape, where a null user skips the guard entirely.
  if v_uid is null then
    raise exception 'track_file_upload: not signed in' using errcode = '28000';
  end if;

  v_np := np_id::text;

  if not exists (
    select 1 from public.nonprofit_team nt
    where nt.nonprofit_id = v_np
      and nt.profile_id = v_uid
      and nt.status = 'active'
  ) and not exists (
    select 1 from public.nonprofits n
    where n.id = v_np and n.owner_id = v_uid
  ) then
    raise exception 'track_file_upload: not a member of this organisation'
      using errcode = '42501';
  end if;

  insert into public.nonprofit_agent_usage (nonprofit_id, file_uploads_count, storage_bytes)
  values (v_np, 1, file_bytes)
  on conflict (nonprofit_id)
  do update set
    file_uploads_count = nonprofit_agent_usage.file_uploads_count + 1,
    storage_bytes = nonprofit_agent_usage.storage_bytes + file_bytes,
    updated_at = now();
end;
$function$;

comment on function public.track_file_upload(uuid, bigint) is
  'Increments the upload counter and stored bytes for an organisation the CALLER is an active '
  'member of. np_id is validated against the session before the upsert. SEC-02.';

-- ── track_pdf_export ─────────────────────────────────────────────────────────
create or replace function public.track_pdf_export(
  np_id uuid,
  pdf_type text default 'unknown'::text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_np text;
begin
  if v_uid is null then
    raise exception 'track_pdf_export: not signed in' using errcode = '28000';
  end if;

  v_np := np_id::text;

  if not exists (
    select 1 from public.nonprofit_team nt
    where nt.nonprofit_id = v_np
      and nt.profile_id = v_uid
      and nt.status = 'active'
  ) and not exists (
    select 1 from public.nonprofits n
    where n.id = v_np and n.owner_id = v_uid
  ) then
    raise exception 'track_pdf_export: not a member of this organisation'
      using errcode = '42501';
  end if;

  insert into public.nonprofit_agent_usage (
    nonprofit_id, pdf_exports_count, pdf_exports_monthly, pdf_exports_reset_date, last_pdf_type
  )
  values (v_np, 1, 1, date_trunc('month', current_date)::date, pdf_type)
  on conflict (nonprofit_id)
  do update set
    pdf_exports_count = nonprofit_agent_usage.pdf_exports_count + 1,
    pdf_exports_monthly = case
      when nonprofit_agent_usage.pdf_exports_reset_date < date_trunc('month', current_date)::date
      then 1
      else nonprofit_agent_usage.pdf_exports_monthly + 1
    end,
    pdf_exports_reset_date = case
      when nonprofit_agent_usage.pdf_exports_reset_date < date_trunc('month', current_date)::date
      then date_trunc('month', current_date)::date
      else nonprofit_agent_usage.pdf_exports_reset_date
    end,
    last_pdf_type = pdf_type,
    updated_at = now();
end;
$function$;

comment on function public.track_pdf_export(uuid, text) is
  'Increments the PDF export counters for an organisation the CALLER is an active member of. '
  'np_id is validated against the session before the upsert. SEC-02.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. Both now name an authorization helper, so SEC-02 stops counting them:
--      select p.proname
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public'
--         and p.proname in ('track_file_upload','track_pdf_export')
--         and pg_get_functiondef(p.oid) !~* '(is_platform_admin|is_member_of_tenant|nonprofit_team_role_tier|check_nonprofit_access|auth\.uid)';
--    Expect 0 rows.
--
-- 2. Signatures unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname in ('track_file_upload','track_pdf_export');
--    Expect track_file_upload(uuid, int8) -> void and track_pdf_export(uuid, text) -> void.
--
-- 3. Counters are unchanged by this migration, which alters no rows:
--      select nonprofit_id, file_uploads_count, storage_bytes, pdf_exports_count,
--             pdf_exports_monthly
--        from public.nonprofit_agent_usage order by nonprofit_id;
--    Run this before and after applying. Expect an identical result.
--
-- 4. Behavioural check: upload a file in your own organisation and confirm
--    file_uploads_count moves by one. Then call track_pdf_export with another
--    organisation's id; it must raise 42501 and leave that row untouched.
