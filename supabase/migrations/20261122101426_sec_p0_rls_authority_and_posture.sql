-- 20261122101426_sec_p0_rls_authority_and_posture.sql
--
-- Allocated by: npm run migrations:new -- sec_p0_rls_authority_and_posture
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-sec-db-rls-p0-posture/schema-attestation.md
--   .claude/plans/2026-11-22-sec-db-rls-p0-posture/security-attestation.md
--
-- Summary of P0 and P1 security posture fixes:
--   1. P0: public.campaign_needs cross-tenant leak fix. Replaces the open
--      `true OR ...` predicate on campaign_needs_select_norm with role-disjoint
--      SELECT policies: anon reads line items only when the parent campaign is
--      active AND its organization is published in nonprofits_public (active and
--      not hidden); authenticated reads those published rows plus all rows of
--      organizations where the caller is an active member, owner, active org
--      admin, or platform admin. Split by browser role because anon lacks
--      EXECUTE on can_access_nonprofit_id / is_admin and SELECT on
--      nonprofit_team.
--   2. P0: public.nonprofits.hipaa_or_confidential_mode authority guard. Adds
--      hipaa_or_confidential_mode to enforce_nonprofit_authority_columns()
--      (preserving all 19 existing guarded columns verbatim and pinning
--      search_path = public, pg_temp) so browser callers cannot toggle or
--      downgrade workspace HIPAA/confidential subprocessor fencing via direct
--      PostgREST UPDATE.
--   3. P0: public.org_assertions self-publication and team-status lockdown.
--      Tightens org_assertions_select, org_assertions_insert, and
--      org_assertions_update to strictly require nonprofit_team.status = 'active'
--      (dropping NULL and 'approved'), gates public reads on active unhidden
--      organizations via nonprofits_public, and requires leadership/approver
--      authority (user_has_capability('feature:settings_admin'), active
--      operator_role in ('approver','admin','owner'), active nonprofit_admins in
--      ('owner','admin'), nonprofits.owner_id, or platform admin) whenever
--      publication_state = 'public'.
--   4. P1: enforce_profile_authority_columns() NULL-safe admin check
--      (not coalesce(public.is_admin(), false)), search_path = public, pg_temp
--      pins on SECURITY DEFINER helpers, REVOKE EXECUTE FROM PUBLIC on
--      search_bmf_nonprofits(text, integer), and REVOKE UPDATE, DELETE FROM anon
--      on account_erasure_requests and contact_submissions.
--   5. P1: storage.objects active-team membership enforcement on
--      nonprofit-public-media and nonprofit-assets, plus replacing the public
--      bucket-listing SELECT policy on nonprofit-public-media with an
--      authenticated active-team SELECT policy while keeping storage.buckets
--      public = true direct URL serving intact.
--
-- No em dashes. Additive and transactional.

begin;

set local lock_timeout = '5s';

-- ============================================================================
-- 1. P0: public.campaign_needs SELECT cross-tenant leak fix
-- ============================================================================

do $$
begin
  drop policy if exists "Campaign needs are publicly readable" on public.campaign_needs;
end $$;

drop policy if exists campaign_needs_select_norm on public.campaign_needs;
create policy campaign_needs_select_norm
  on public.campaign_needs
  as permissive
  for select
  to anon
  using (
    exists (
      select 1
      from public.campaigns c
      join public.nonprofits_public np on np.id = c.nonprofit_id
      where c.id = campaign_needs.campaign_id
        and c.status = 'active'
        and np.status = 'active'
        and np.is_hidden is not true
    )
  );

comment on policy campaign_needs_select_norm on public.campaign_needs is
  '20261122101426: anon reads campaign_needs only when the parent campaign is active and its owning organization is active and unhidden.';

drop policy if exists campaign_needs_select_authenticated on public.campaign_needs;
create policy campaign_needs_select_authenticated
  on public.campaign_needs
  as permissive
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.campaigns c
      join public.nonprofits_public np on np.id = c.nonprofit_id
      where c.id = campaign_needs.campaign_id
        and c.status = 'active'
        and np.status = 'active'
        and np.is_hidden is not true
    )
    or public.can_access_nonprofit_id(campaign_needs.nonprofit_id)
    or exists (
      select 1
      from public.nonprofit_team nt
      where nt.nonprofit_id = campaign_needs.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and nt.status = 'active'
    )
    or exists (
      select 1
      from public.nonprofits n
      where n.id = campaign_needs.nonprofit_id
        and n.owner_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.nonprofit_admins na
      where na.nonprofit_id = campaign_needs.nonprofit_id
        and na.user_id = (select auth.uid())
        and na.status = 'active'
    )
    or coalesce(public.is_admin(), false)
  );

comment on policy campaign_needs_select_authenticated on public.campaign_needs is
  '20261122101426: authenticated callers read active campaign line items of active unhidden organizations, plus all campaign_needs of organizations where they hold an active seat, ownership, or platform-admin role.';

-- ============================================================================
-- 2. P0: public.nonprofits.hipaa_or_confidential_mode authority trigger guard
-- ============================================================================

create or replace function public.enforce_nonprofit_authority_columns()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  changed text[] := array[]::text[];
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if current_user = 'authenticated' and coalesce(public.is_admin(), false) then
    return new;
  end if;

  if new.plan_type is distinct from old.plan_type then changed := array_append(changed, 'plan_type'); end if;
  if new.subscription_status is distinct from old.subscription_status then changed := array_append(changed, 'subscription_status'); end if;
  if new.trial_ends_at is distinct from old.trial_ends_at then changed := array_append(changed, 'trial_ends_at'); end if;
  if new.ai_policy is distinct from old.ai_policy then changed := array_append(changed, 'ai_policy'); end if;
  if new.phil_memory_addon_bytes is distinct from old.phil_memory_addon_bytes then changed := array_append(changed, 'phil_memory_addon_bytes'); end if;
  if new.verification_status is distinct from old.verification_status then changed := array_append(changed, 'verification_status'); end if;
  if new.verification_date is distinct from old.verification_date then changed := array_append(changed, 'verification_date'); end if;
  if new.trust_score is distinct from old.trust_score then changed := array_append(changed, 'trust_score'); end if;
  if new.financial_grade is distinct from old.financial_grade then changed := array_append(changed, 'financial_grade'); end if;
  if new.transparency_tier is distinct from old.transparency_tier then changed := array_append(changed, 'transparency_tier'); end if;
  if new.quality_score is distinct from old.quality_score then changed := array_append(changed, 'quality_score'); end if;
  if new.quality_tier is distinct from old.quality_tier then changed := array_append(changed, 'quality_tier'); end if;
  if new.is_priority is distinct from old.is_priority then changed := array_append(changed, 'is_priority'); end if;
  if new.stripe_account_id is distinct from old.stripe_account_id then changed := array_append(changed, 'stripe_account_id'); end if;
  if new.stripe_customer_id is distinct from old.stripe_customer_id then changed := array_append(changed, 'stripe_customer_id'); end if;
  if new.charges_enabled is distinct from old.charges_enabled then changed := array_append(changed, 'charges_enabled'); end if;
  if new.charges_submitted is distinct from old.charges_submitted then changed := array_append(changed, 'charges_submitted'); end if;
  if new.total_donations_received is distinct from old.total_donations_received then changed := array_append(changed, 'total_donations_received'); end if;
  if new.donation_count is distinct from old.donation_count then changed := array_append(changed, 'donation_count'); end if;
  if new.hipaa_or_confidential_mode is distinct from old.hipaa_or_confidential_mode then changed := array_append(changed, 'hipaa_or_confidential_mode'); end if;

  if cardinality(changed) > 0 then
    raise exception 'Not authorized to change organization billing, verification or trust fields: %',
      array_to_string(changed, ', ')
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.enforce_nonprofit_authority_columns() is
  'Refuses a user-JWT change to nonprofits billing, quota, verification, trust, Stripe, and hipaa_or_confidential_mode columns unless coalesce(public.is_admin(), false). service_role, postgres, and SECURITY DEFINER callers pass. SECURITY INVOKER so current_user names the real writer.';

revoke all on function public.enforce_nonprofit_authority_columns() from public, anon, authenticated;

drop trigger if exists tr_enforce_nonprofit_authority_columns on public.nonprofits;
create trigger tr_enforce_nonprofit_authority_columns
  before update on public.nonprofits
  for each row
  execute function public.enforce_nonprofit_authority_columns();

-- ============================================================================
-- 3. P0: public.org_assertions self-publication and team-status lockdown
-- ============================================================================

drop policy if exists org_assertions_select on public.org_assertions;
create policy org_assertions_select
  on public.org_assertions
  as permissive
  for select
  to authenticated
  using (
    (
      publication_state = 'public'
      and exists (
        select 1
        from public.nonprofits_public np
        where np.id = org_assertions.nonprofit_id
          and np.status = 'active'
          and np.is_hidden is not true
      )
    )
    or exists (
      select 1
      from public.nonprofit_team nt
      where nt.nonprofit_id = org_assertions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and nt.status = 'active'
    )
    or exists (
      select 1
      from public.nonprofits n
      where n.id = org_assertions.nonprofit_id
        and n.owner_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.nonprofit_admins na
      where na.nonprofit_id = org_assertions.nonprofit_id
        and na.user_id = (select auth.uid())
        and na.status = 'active'
    )
    or coalesce(public.is_admin(), false)
  );

comment on policy org_assertions_select on public.org_assertions is
  '20261122101426: public assertions of active unhidden organizations, plus all assertions of organizations where the caller holds an active seat, ownership, or platform-admin role.';

drop policy if exists org_assertions_insert on public.org_assertions;
create policy org_assertions_insert
  on public.org_assertions
  as permissive
  for insert
  to authenticated
  with check (
    (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or coalesce(public.is_admin(), false)
    )
    and (
      publication_state <> 'public'
      or public.user_has_capability(org_assertions.nonprofit_id, 'feature:settings_admin')
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
          and nt.operator_role in ('approver', 'admin', 'owner')
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
          and na.role in ('owner', 'admin')
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or coalesce(public.is_admin(), false)
    )
  );

comment on policy org_assertions_insert on public.org_assertions is
  '20261122101426: active org members, owners, active org admins, and platform admins may insert non-public assertions; publication_state = public requires leadership or approver authority.';

drop policy if exists org_assertions_update on public.org_assertions;
create policy org_assertions_update
  on public.org_assertions
  as permissive
  for update
  to authenticated
  using (
    (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or coalesce(public.is_admin(), false)
    )
    and (
      publication_state <> 'public'
      or public.user_has_capability(org_assertions.nonprofit_id, 'feature:settings_admin')
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
          and nt.operator_role in ('approver', 'admin', 'owner')
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
          and na.role in ('owner', 'admin')
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or coalesce(public.is_admin(), false)
    )
  )
  with check (
    (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or coalesce(public.is_admin(), false)
    )
    and (
      publication_state <> 'public'
      or public.user_has_capability(org_assertions.nonprofit_id, 'feature:settings_admin')
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = org_assertions.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
          and nt.operator_role in ('approver', 'admin', 'owner')
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = org_assertions.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
          and na.role in ('owner', 'admin')
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = org_assertions.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
      or coalesce(public.is_admin(), false)
    )
  );

comment on policy org_assertions_update on public.org_assertions is
  '20261122101426: active org members, owners, active org admins, and platform admins may supersede non-public assertions; mutating or publishing publication_state = public rows requires leadership or approver authority.';

-- ============================================================================
-- 4. P1: enforce_profile_authority_columns() NULL fix, pg_temp pins, and ACLs
-- ============================================================================

create or replace function public.enforce_profile_authority_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  changing_authority boolean;
begin
  if tg_op = 'INSERT' then
    changing_authority := (new.role is distinct from 'community')
                       or (new.user_type is distinct from 'donor');
  else
    changing_authority := (new.role is distinct from old.role)
                       or (new.user_type is distinct from old.user_type);
  end if;

  if changing_authority then
    if auth.uid() is not null and not coalesce(public.is_admin(), false) then
      raise exception
        'Not authorized to set profile role or user_type'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_authority_columns() from public, anon;
grant execute on function public.enforce_profile_authority_columns() to authenticated, service_role;

alter function public.is_admin() set search_path = public, pg_temp;
alter function public.user_has_capability(text, text) set search_path = public, pg_temp;
alter function public.can_access_nonprofit_id(text) set search_path = public, pg_temp;
alter function public.can_manage_storage_for_nonprofit(text) set search_path = public, pg_temp;

revoke execute on function public.search_bmf_nonprofits(text, integer) from public;
grant execute on function public.search_bmf_nonprofits(text, integer) to anon, authenticated, service_role;

revoke update, delete on table public.account_erasure_requests, public.contact_submissions from anon;

-- ============================================================================
-- 5. P1: storage.objects active-team membership enforcement
-- ============================================================================

do $$
begin
  drop policy if exists "Public read access for public media objects" on storage.objects;
end $$;

drop policy if exists "Team can read public media objects" on storage.objects;
create policy "Team can read public media objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'nonprofit-public-media'
    and (
      public.storage_object_nonprofit_id(name) in (
        select nonprofit_team.nonprofit_id
        from public.nonprofit_team
        where nonprofit_team.profile_id = (select auth.uid())
          and nonprofit_team.status = 'active'
      )
      or public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
    )
  );

drop policy if exists "Team can insert public media objects" on storage.objects;
create policy "Team can insert public media objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'nonprofit-public-media'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists "Team can update public media objects" on storage.objects;
create policy "Team can update public media objects"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'nonprofit-public-media'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  )
  with check (
    bucket_id = 'nonprofit-public-media'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists "Team can delete public media objects" on storage.objects;
create policy "Team can delete public media objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'nonprofit-public-media'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists "Org members can read nonprofit assets" on storage.objects;
create policy "Org members can read nonprofit assets"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'nonprofit-assets'
    and (
      public.storage_object_nonprofit_id(name) in (
        select nonprofit_team.nonprofit_id::text
        from public.nonprofit_team
        where nonprofit_team.profile_id = (select auth.uid())
          and nonprofit_team.status = 'active'
      )
      or public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
    )
  );

drop policy if exists "Team can insert workspace library objects" on storage.objects;
create policy "Team can insert workspace library objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'nonprofit-assets'
    and (storage.foldername(name))[2] = 'workspace'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists "Team can update workspace library objects" on storage.objects;
create policy "Team can update workspace library objects"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'nonprofit-assets'
    and (storage.foldername(name))[2] = 'workspace'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  )
  with check (
    bucket_id = 'nonprofit-assets'
    and (storage.foldername(name))[2] = 'workspace'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

drop policy if exists "Team can delete workspace library objects" on storage.objects;
create policy "Team can delete workspace library objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'nonprofit-assets'
    and (storage.foldername(name))[2] = 'workspace'
    and public.storage_object_nonprofit_id(name) in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

-- ============================================================================
-- 6. Fail-closed catalog verification
-- ============================================================================

do $$
declare
  v_count int;
  v_def text;
  v_bad text;
begin
  -- 1. campaign_needs: exactly 2 SELECT policies (anon + authenticated), no bare true
  select count(*)
    into v_count
    from pg_policy
   where polrelid = 'public.campaign_needs'::regclass
     and polcmd in ('r', '*');
  if v_count <> 2 then
    raise exception 'campaign_needs: expected 2 SELECT policies, found %', v_count;
  end if;

  select string_agg(polname || ':' || pg_get_expr(polqual, polrelid), '; ')
    into v_bad
    from pg_policy
   where polrelid = 'public.campaign_needs'::regclass
     and polcmd in ('r', '*')
     and regexp_replace(pg_get_expr(polqual, polrelid), '\s+', ' ', 'g') ~* '(^\(?true\s+or|\s+or\s+true\)?$|^\(?true\)?$)';
  if v_bad is not null then
    raise exception 'campaign_needs: open true branch survived: %', v_bad;
  end if;

  -- 2. enforce_nonprofit_authority_columns guards hipaa_or_confidential_mode + pg_temp
  select pg_get_functiondef('public.enforce_nonprofit_authority_columns()'::regprocedure)
    into v_def;
  if v_def !~* 'hipaa_or_confidential_mode' or v_def !~* 'pg_temp' then
    raise exception 'enforce_nonprofit_authority_columns missing hipaa_or_confidential_mode or pg_temp';
  end if;

  -- 3. enforce_profile_authority_columns uses coalesce(public.is_admin(), false) + pg_temp
  select pg_get_functiondef('public.enforce_profile_authority_columns()'::regprocedure)
    into v_def;
  if v_def !~* 'not\s+coalesce\(public\.is_admin\(\),\s*false\)' or v_def !~* 'pg_temp' then
    raise exception 'enforce_profile_authority_columns missing coalesce(public.is_admin(), false) or pg_temp';
  end if;

  -- 4. All 4 helper functions carry pg_temp in proconfig
  select string_agg(proname, ', ')
    into v_bad
    from pg_proc
   where oid in (
     'public.is_admin()'::regprocedure,
     'public.user_has_capability(text, text)'::regprocedure,
     'public.can_access_nonprofit_id(text)'::regprocedure,
     'public.can_manage_storage_for_nonprofit(text)'::regprocedure
   )
     and not exists (
       select 1
       from unnest(coalesce(proconfig, array[]::text[])) as cfg
       where cfg ~* 'search_path=.*pg_temp'
     );
  if v_bad is not null then
    raise exception 'SECURITY DEFINER helpers missing pg_temp in search_path: %', v_bad;
  end if;

  -- 5. org_assertions policies carry no NULL/approved team status and gate public writes
  select string_agg(polname, ', ')
    into v_bad
    from pg_policy
   where polrelid = 'public.org_assertions'::regclass
     and (
       coalesce(pg_get_expr(polqual, polrelid), '') ~* '(status\s+is\s+null|''approved'')'
       or coalesce(pg_get_expr(polwithcheck, polrelid), '') ~* '(status\s+is\s+null|''approved'')'
     );
  if v_bad is not null then
    raise exception 'org_assertions policies still permit status IS NULL or approved: %', v_bad;
  end if;

  -- 6. search_bmf_nonprofits revoked from PUBLIC (=X/) while keeping anon/authenticated/service_role
  if exists (
    select 1
      from pg_proc
     where oid = 'public.search_bmf_nonprofits(text, integer)'::regprocedure
       and coalesce(array_to_string(proacl, ','), '') ~ '(^|,)=X/'
  ) then
    raise exception 'search_bmf_nonprofits still grants EXECUTE to PUBLIC';
  end if;

  -- 7. anon holds neither UPDATE nor DELETE on account_erasure_requests or contact_submissions
  if has_table_privilege('anon', 'public.account_erasure_requests', 'UPDATE')
     or has_table_privilege('anon', 'public.account_erasure_requests', 'DELETE')
     or has_table_privilege('anon', 'public.contact_submissions', 'UPDATE')
     or has_table_privilege('anon', 'public.contact_submissions', 'DELETE') then
    raise exception 'anon still holds UPDATE or DELETE on account_erasure_requests or contact_submissions';
  end if;

  -- 8. storage.objects: no anon-reachable policy on nonprofit-public-media, and active team status enforced
  if exists (
    select 1
      from pg_policy
     where polrelid = 'storage.objects'::regclass
       and polname = 'Public read access for public media objects'
  ) then
    raise exception 'storage.objects still carries Public read access for public media objects';
  end if;

  select string_agg(polname, ', ')
    into v_bad
    from pg_policy
   where polrelid = 'storage.objects'::regclass
     and polname in (
       'Team can read public media objects',
       'Team can insert public media objects',
       'Team can update public media objects',
       'Team can delete public media objects',
       'Org members can read nonprofit assets',
       'Team can insert workspace library objects',
       'Team can update workspace library objects',
       'Team can delete workspace library objects'
     )
     and (
       (polqual is not null and pg_get_expr(polqual, polrelid) !~* 'status\s*=\s*''active''')
       or (polwithcheck is not null and pg_get_expr(polwithcheck, polrelid) !~* 'status\s*=\s*''active''')
     );
  if v_bad is not null then
    raise exception 'storage.objects team policies missing status = active: %', v_bad;
  end if;
end $$;

commit;
