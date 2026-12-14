-- Self-serve onboarding: claim an unclaimed nonprofit, and remove a member.
--
-- WHY. Today a nonprofit cannot onboard itself. Proven against prod:
--   * acceptTeamJoin refuses without an invite token.
--   * The RLS INSERT policy on nonprofit_team calls
--     can_manage_nonprofit_team_member, whose second line is
--     `if target_profile_id = auth.uid() then return false`.
--   So NOBODY can create their own team row, and the first person at a new
--   organisation has no admin to invite them. A closed loop.
--   Funnel evidence: 22 signups, 6 with any membership, 1 real claimed org.
--
-- The guard grants authority two ways: `nonprofits.owner_id = auth.uid()`, or an
-- active team row of sufficient tier. This function takes the SECOND route and
-- deliberately does NOT set owner_id.
--
-- Why: an existing trigger, enforce_nonprofit_owner_column, refuses any owner_id
-- change by a non-admin, including NULL -> self. That is takeover protection, and
-- relaxing it would let ANY authenticated user set themselves as owner by a plain
-- table update, bypassing every guard below. Found by testing this function
-- against prod, which is the composition rule in .claude/rules/security-truth.md:
-- a layer whose safety argument depends on another layer must verify that layer.
-- So owner_id stays a platform-admin field, and claiming grants the first ADMIN
-- TEAM ROW, which is all the workspace actually requires.
--
-- SECURITY POSTURE. A naive "anyone may claim any listed org" RPC is an org
-- takeover primitive, which is exactly the class of hole the 2026-07-31 survey
-- found five of. So claiming is NOT self-approving by default:
--
--   * Auto-approved ONLY when the caller's VERIFIED email proves affiliation:
--     it matches executive_director_email, or its domain matches the org's
--     website domain. Both are org-controlled facts, not caller-supplied.
--   * Otherwise the claim is recorded as PENDING (is_pending_claim,
--     pending_owner_id) for a platform admin to approve. Pending grants nothing.
--   * Refuses outright on an org that already has an owner or any active member.
--   * Requires a confirmed email. An unconfirmed address proves nothing.
--
-- Every outcome writes public.audit_logs, which already exists, carries 12079
-- rows, and has DELETE `false` so the trail is immutable.

-- ── 1. Claim ────────────────────────────────────────────────────────────────

create or replace function public.claim_nonprofit(p_nonprofit_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_org record;
  v_domain text;
  v_site_domain text;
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

  select n.id, n.name, n.owner_id, n.executive_director_email, n.website_url,
         n.onboarding_status, n.is_pending_claim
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

  v_domain := lower(split_part(v_email, '@', 2));
  -- Strip scheme, any www., and everything from the first slash.
  v_site_domain := lower(
    split_part(regexp_replace(coalesce(v_org.website_url, ''), '^https?://(www\.)?', ''), '/', 1)
  );

  if v_org.executive_director_email is not null
     and lower(v_org.executive_director_email) = lower(v_email) then
    v_auto := true;
    v_reason := 'email matches the organisation''s listed director address';
  elsif v_site_domain <> '' and v_domain = v_site_domain then
    v_auto := true;
    v_reason := format('email domain %s matches the organisation website', v_domain);
  else
    v_reason := 'no verifiable affiliation; queued for review';
  end if;

  if v_auto then
    -- owner_id is intentionally untouched; see the header. enforce_nonprofit_owner_column
    -- owns that column and only a platform admin may move it.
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
$$;

comment on function public.claim_nonprofit(text) is
  'Become the first ADMIN of an unclaimed nonprofit. Does NOT set owner_id, which enforce_nonprofit_owner_column reserves for platform admins. Auto-approves only on a verified email match against the org''s own director address or website domain; otherwise records a pending claim that grants nothing. Refuses if the org has an owner or any active member.';

revoke all on function public.claim_nonprofit(text) from public, anon;
grant execute on function public.claim_nonprofit(text) to authenticated;

-- ── 2. Remove a member ──────────────────────────────────────────────────────

create or replace function public.remove_nonprofit_team_member(
  p_nonprofit_id text,
  p_profile_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_target record;
  v_remaining int;
begin
  if v_uid is null then
    raise exception 'remove_nonprofit_team_member: not signed in' using errcode = '28000';
  end if;

  -- Reuses the SAME authority check the INSERT policy uses, so add and remove
  -- can never drift apart. It already refuses self-targeting and enforces the
  -- role tier, and it treats nonprofits.owner_id as authority.
  if not public.can_manage_nonprofit_team_member(p_nonprofit_id, p_profile_id, null) then
    raise exception 'remove_nonprofit_team_member: not permitted' using errcode = '42501';
  end if;

  select t.id, t.role, t.status into v_target
  from public.nonprofit_team t
  where t.nonprofit_id = p_nonprofit_id and t.profile_id = p_profile_id;

  if v_target.id is null then
    raise exception 'remove_nonprofit_team_member: not a member of this organisation'
      using errcode = 'P0002';
  end if;

  -- Never strip an organisation of its last active admin. An org nobody can
  -- administer is unrecoverable without platform intervention.
  select count(*) into v_remaining
  from public.nonprofit_team t
  where t.nonprofit_id = p_nonprofit_id
    and t.status = 'active'
    and t.role = 'admin'
    and t.profile_id <> p_profile_id;

  if v_target.role = 'admin' and v_target.status = 'active' and v_remaining = 0 then
    raise exception 'remove_nonprofit_team_member: this is the last admin; promote someone else first'
      using errcode = '42501';
  end if;

  -- Deactivate rather than delete: the audit trail must still be able to name
  -- who this was, and a hard delete would orphan every row that references them.
  --
  -- Corrected 2026-08-04 by 20260805012226_fix_remove_team_member_status_check.
  -- This line read 'removed', which nonprofit_team_status_check has never
  -- permitted: it allows exactly ('pending', 'active', 'inactive'), so every
  -- call to this function raised 23514 and no member could be removed. Fixed
  -- HERE as well as in that migration because this file is future-dated
  -- (20260805090000) and therefore replays AFTER it, so leaving the old value
  -- here would let a later apply pass silently reinstate the bug. The removal is
  -- recorded as an EVENT in the audit row below; the column holds the STATE.
  update public.nonprofit_team
     set status = 'inactive'
   where id = v_target.id;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, metadata
  )
  values (
    v_uid, p_nonprofit_id, 'nonprofit.team.member_removed', 'completed',
    jsonb_build_object('profile_id', p_profile_id, 'role', v_target.role, 'status', v_target.status),
    jsonb_build_object('profile_id', p_profile_id, 'role', v_target.role, 'status', 'inactive'),
    jsonb_build_object('reason', p_reason)
  );

  return jsonb_build_object('removed', true, 'profile_id', p_profile_id);
end;
$$;

comment on function public.remove_nonprofit_team_member(text, uuid, text) is
  'Deactivate a team member. Reuses can_manage_nonprofit_team_member so add and remove authority cannot drift. Refuses to remove the last active admin. Writes an immutable audit row.';

revoke all on function public.remove_nonprofit_team_member(text, uuid, text) from public, anon;
grant execute on function public.remove_nonprofit_team_member(text, uuid, text) to authenticated;
