-- 20261005180415_claim_pending_owner_no_write.sql
--
-- Allocated by: npm run migrations:new -- claim_pending_owner_no_write
--
-- T510: a pending claim no longer grants writes, and a claim never auto-approves
-- on a column the claimant could have written.
--
-- Live read 2026-10-05 (pg_policy, pg_get_functiondef, read-only transaction):
--   * claim_nonprofit(text) is SECURITY DEFINER, executable by authenticated, and on
--     any org with no owner and no active team member (630 of 631) it either
--     auto-approves (ED email match, or email domain = website_url domain) or sets
--     pending_owner_id = caller.
--   * nonprofits_update_authenticated_norm admits pending_owner_id = auth.uid() on
--     USING and WITH CHECK, and authenticated holds UPDATE on all 180 columns. So a
--     pending claimant could rewrite website_url (or executive_director_email), call
--     claim_nonprofit again, and be auto-approved as an active team admin.
--   * nonprofit_films insert, update and delete admit the same pending branch.
--
-- What this keeps, branch by branch (see the 2026-08-04 normalizer incident: the
-- _norm policy is the only carrier of these, so it is narrowed in place with ALTER
-- POLICY, never dropped):
--   * is_admin()                     platform staff, unchanged
--   * owner_id = auth.uid()          the owner, unchanged
--   * active nonprofit_admins row    org admins, unchanged
--   * pending_owner_id = auth.uid()  REMOVED. No code path writes the row as a
--     pending owner; owner_id moves only through tr_enforce_nonprofit_owner_column
--     (current owner or platform admin) or account-erasure's service-role handoff,
--     and neither reads this branch. Ownership transfer is unaffected.
--
-- claim_nonprofit keeps the executive_director_email auto-approve: after this
-- migration a claimant cannot write that column on an org they do not already run,
-- and the caller's own mailbox is proven by email_confirmed_at. The website_url
-- branch is removed outright, per T510: a domain match now queues for review.
-- nonprofit_films SELECT keeps its pending branch (read only, own org's films).

begin;

alter policy nonprofits_update_authenticated_norm on public.nonprofits
  using (
    is_admin()
    or owner_id = (select auth.uid())
    or id in (
      select nonprofit_admins.nonprofit_id from public.nonprofit_admins
      where nonprofit_admins.user_id = (select auth.uid())
        and nonprofit_admins.status = 'active'
    )
  )
  with check (
    is_admin()
    or owner_id = (select auth.uid())
    or id in (
      select nonprofit_admins.nonprofit_id from public.nonprofit_admins
      where nonprofit_admins.user_id = (select auth.uid())
        and nonprofit_admins.status = 'active'
    )
  );

comment on policy nonprofits_update_authenticated_norm on public.nonprofits is
  'normalized 2026-08-03, OR of: Admins have full control | Nonprofit owners and admins can update their org | Owners can update their own intake data | Owners can update their own nonprofit. Corrected 2026-08-04 by 20260804160000: the org-admin branch requires nonprofit_admins.status = ''active'' and this is the only permissive UPDATE policy for authenticated. Corrected 2026-10-05 (T510): the pending_owner_id branch is removed; a pending claim grants no write.';

alter policy nonprofit_films_insert_authenticated on public.nonprofit_films
  with check (
    is_admin() or exists (
      select 1 from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

alter policy nonprofit_films_update_authenticated on public.nonprofit_films
  using (
    is_admin() or exists (
      select 1 from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  )
  with check (
    is_admin() or exists (
      select 1 from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

alter policy nonprofit_films_delete_authenticated on public.nonprofit_films
  using (
    is_admin() or exists (
      select 1 from public.nonprofits n
      where n.id = nonprofit_films.nonprofit_id
        and (
          n.owner_id = (select auth.uid())
          or n.id in (
            select na.nonprofit_id from public.nonprofit_admins na
            where na.user_id = (select auth.uid()) and na.status = 'active'
          )
        )
    )
  );

create or replace function public.claim_nonprofit(p_nonprofit_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_org record;
  v_auto boolean := false;
  v_reason text;
begin
  if v_uid is null then
    raise exception 'claim_nonprofit: not signed in' using errcode = '28000';
  end if;

  select u.email, u.email_confirmed_at into v_email, v_confirmed
  from auth.users u where u.id = v_uid;

  -- An unconfirmed address proves nothing about who the caller is.
  if v_confirmed is null then
    raise exception 'claim_nonprofit: confirm your email address first'
      using errcode = '28000';
  end if;

  select n.id, n.name, n.owner_id, n.executive_director_email
    into v_org
  from public.nonprofits n where n.id = p_nonprofit_id;

  if v_org.id is null then
    raise exception 'claim_nonprofit: no such organisation' using errcode = 'P0002';
  end if;

  -- Already owned, or already staffed: not claimable. Joining an active org is
  -- what accept_team_invitation is for, and it requires an invite on purpose.
  if v_org.owner_id is not null then
    raise exception 'claim_nonprofit: this organisation is already claimed'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.nonprofit_team t
    where t.nonprofit_id = p_nonprofit_id and t.status = 'active'
  ) then
    raise exception 'claim_nonprofit: this organisation already has members; ask one of them for an invitation'
      using errcode = '42501';
  end if;

  -- The only automatic approval: the caller's confirmed mailbox IS the director
  -- address on file. A claimant cannot write that column on an org they do not
  -- already run (T510 removed the pending_owner_id write branch). website_url is
  -- never evidence: it was claimant-writable, and a domain match proves nothing
  -- about who controls the org's listing.
  if v_org.executive_director_email is not null
     and lower(v_org.executive_director_email) = lower(v_email) then
    v_auto := true;
    v_reason := 'email matches the organisation''s listed director address';
  else
    v_reason := 'no verifiable affiliation; queued for review';
  end if;

  if v_auto then
    -- owner_id is intentionally untouched. enforce_nonprofit_owner_column owns
    -- that column and only a platform admin may move it.
    update public.nonprofits
       set onboarding_status = 'claimed',
           is_pending_claim = false,
           pending_owner_id = null
     where id = p_nonprofit_id;

    -- The first team row. This is the ONLY path that may create one for
    -- yourself, and it is why the function is SECURITY DEFINER.
    insert into public.nonprofit_team (nonprofit_id, profile_id, role, status, joined_at)
    values (p_nonprofit_id, v_uid, 'admin', 'active', now())
    on conflict do nothing;
  else
    -- A pending claim records who asked. It grants no write (T510).
    update public.nonprofits
       set is_pending_claim = true,
           pending_owner_id = v_uid
     where id = p_nonprofit_id;
  end if;

  insert into public.audit_logs (user_id, nonprofit_id, action, status, metadata)
  values (
    v_uid, p_nonprofit_id,
    case when v_auto then 'nonprofit.claim.approved' else 'nonprofit.claim.pending' end,
    case when v_auto then 'approved' else 'pending' end,
    jsonb_build_object('reason', v_reason, 'org_name', v_org.name)
  );

  return jsonb_build_object('approved', v_auto, 'reason', v_reason);
end;
$function$;

commit;
