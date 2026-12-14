-- 20261205210100_multi_stakeholder_principals_and_grants.sql
--
-- WHY THIS EXISTS.
-- Cell 1 of the dark-flagged multi-stakeholder data orchestration layer
-- (multi_stakeholder_orchestration_v1, D-2026-12-05a, gated per D-2026-10-06a).
-- A person can wear several hats: nonprofit staff, board treasurer, foundation
-- program officer, corporate CSR lead, donor, beneficiary pass holder. Each hat is
-- a membership in a stakeholder principal. A nonprofit shares a bounded slice of its
-- record with another principal through a bilateral workspace grant, usually issued
-- as a hashed invite link.
--
--   public.stakeholder_principals      One row per non-person party (board, foundation,
--                                      corporate, donor, beneficiary, or a nonprofit's own
--                                      principal). linked_nonprofit_id is null for every
--                                      party that is not a nonprofit.
--   public.principal_memberships       User to principal, with a role tier. One active
--                                      default hat per user.
--   public.bilateral_workspace_grants  Nonprofit (grantor) to principal (grantee), with a
--                                      relationship kind and granted scopes.
--   public.stakeholder_invite_links    Invite tokens, stored only as SHA-256 hex hashes.
--
-- Schema fact: public.nonprofits.id is text (live readback 2026-12-05), so every column
-- that references it is text.
--
-- Who may reach what (authenticated only; anon and PUBLIC hold nothing):
--   * stakeholder_principals: read by active members, the creator, and active members of a
--     nonprofit holding a live grant to it (never through linked_nonprofit_id).
--     Insert by any signed-in user as created_by = self; linking a nonprofit requires
--     being that nonprofit's admin. Update (display columns only) by principal owner/admin.
--   * principal_memberships: a user reads and flips is_default on their own rows only.
--     Insert: the creator adds themselves as owner, or a principal owner/admin adds others
--     (only an owner may add an owner).
--   * bilateral_workspace_grants: read by active grantee principal members and active
--     grantor nonprofit members. Insert and update (status, scopes, expiry) by grantor
--     nonprofit admins only.
--   * stakeholder_invite_links: read and expire by the issuing nonprofit admin or issuing
--     principal admin; the acceptor reads the row they accepted. Acceptance goes only
--     through accept_stakeholder_invite_link, which hashes the raw token server side.
--
-- Helpers are SECURITY INVOKER and read only the caller's own membership rows, which the
-- existing nonprofit_team and nonprofit_admins self-read policies already allow. The one
-- SECURITY DEFINER function (invite acceptance) is required because the invitee cannot yet
-- see the invite or write the grantor's grant; it derives the caller from auth.uid(),
-- never from an argument, and is executable by authenticated only.
--
-- Additive only: four new tables, helpers, policies, indexes. No drops. No top-level
-- transaction control; the migration applier wraps the file.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.stakeholder_principals (
  id uuid primary key default gen_random_uuid(),
  principal_kind text not null
    constraint stakeholder_principals_kind_check
    check (principal_kind in ('nonprofit', 'board', 'foundation', 'corporate', 'donor', 'beneficiary')),
  display_name text not null
    constraint stakeholder_principals_display_name_length
    check (char_length(btrim(display_name)) between 1 and 160),
  slug text unique
    constraint stakeholder_principals_slug_format
    check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  linked_nonprofit_id text references public.nonprofits(id) on delete set null,
  ein text
    constraint stakeholder_principals_ein_format
    check (ein is null or ein ~ '^[0-9]{2}-?[0-9]{7}$'),
  domain text
    constraint stakeholder_principals_domain_length
    check (domain is null or char_length(domain) <= 253),
  metadata jsonb not null default '{}'::jsonb,
  tenant_id text not null generated always as (id::text) stored,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.stakeholder_principals is
  'Multi-stakeholder parties (nonprofit, board, foundation, corporate, donor, beneficiary). '
  'linked_nonprofit_id is null for non-nonprofit parties. Cell 1, D-2026-12-05a.';

create table if not exists public.principal_memberships (
  id uuid primary key default gen_random_uuid(),
  principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_tier text not null
    constraint principal_memberships_role_tier_check
    check (role_tier in ('owner', 'admin', 'approver', 'member', 'observer')),
  title text
    constraint principal_memberships_title_length
    check (title is null or char_length(title) <= 120),
  is_default boolean not null default false,
  status text not null default 'active'
    constraint principal_memberships_status_check
    check (status in ('invited', 'active', 'revoked')),
  tenant_id text not null generated always as (principal_id::text) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint principal_memberships_principal_user_unique unique (principal_id, user_id)
);

comment on table public.principal_memberships is
  'Multi-hat memberships: one row per user per principal. At most one active default per user.';

create table if not exists public.bilateral_workspace_grants (
  id uuid primary key default gen_random_uuid(),
  grantor_nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  grantee_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  relationship_kind text not null
    constraint bilateral_workspace_grants_relationship_check
    check (relationship_kind in (
      'board_fiduciary', 'foundation_grantee_room', 'corporate_csr_partner',
      'donor_stewardship', 'beneficiary_program_pass'
    )),
  granted_scopes text[] not null default '{}'::text[]
    constraint bilateral_workspace_grants_scopes_bounded
    check (cardinality(granted_scopes) <= 32),
  status text not null default 'active'
    constraint bilateral_workspace_grants_status_check
    check (status in ('pending', 'active', 'revoked', 'expired')),
  expires_at timestamptz,
  tenant_id text not null generated always as (grantor_nonprofit_id) stored,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint bilateral_workspace_grants_pair_unique
    unique (grantor_nonprofit_id, grantee_principal_id, relationship_kind)
);

comment on table public.bilateral_workspace_grants is
  'A nonprofit shares a bounded slice of its record with a principal. Read by both sides; '
  'written by grantor nonprofit admins or by invite acceptance.';

create table if not exists public.stakeholder_invite_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique
    constraint stakeholder_invite_links_token_hash_format
    check (token_hash ~ '^[0-9a-f]{64}$'),
  issuer_nonprofit_id text references public.nonprofits(id) on delete cascade,
  issuer_principal_id uuid references public.stakeholder_principals(id) on delete cascade,
  target_principal_kind text not null
    constraint stakeholder_invite_links_target_kind_check
    check (target_principal_kind in ('nonprofit', 'board', 'foundation', 'corporate', 'donor', 'beneficiary')),
  relationship_kind text not null
    constraint stakeholder_invite_links_relationship_check
    check (relationship_kind in (
      'board_fiduciary', 'foundation_grantee_room', 'corporate_csr_partner',
      'donor_stewardship', 'beneficiary_program_pass', 'principal_membership'
    )),
  granted_scopes text[] not null default '{}'::text[]
    constraint stakeholder_invite_links_scopes_bounded
    check (cardinality(granted_scopes) <= 32),
  invited_email text
    constraint stakeholder_invite_links_email_length
    check (invited_email is null or char_length(invited_email) <= 320),
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_principal_id uuid references public.stakeholder_principals(id) on delete set null,
  accepted_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  tenant_id text not null
    generated always as (coalesce(issuer_nonprofit_id, issuer_principal_id::text)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint stakeholder_invite_links_has_issuer
    check (issuer_nonprofit_id is not null or issuer_principal_id is not null)
);

comment on table public.stakeholder_invite_links is
  'Stakeholder invites. Only the SHA-256 hex hash of the token is stored; the raw token '
  'lives in the invite URL. Accepted only through accept_stakeholder_invite_link.';

-- ---------------------------------------------------------------------------
-- 2. Indexes: every foreign key column, plus the one-default-hat rule
-- ---------------------------------------------------------------------------

create index if not exists idx_stakeholder_principals_linked_nonprofit_id
  on public.stakeholder_principals (linked_nonprofit_id);
create index if not exists idx_stakeholder_principals_created_by
  on public.stakeholder_principals (created_by);
create index if not exists idx_principal_memberships_principal_id
  on public.principal_memberships (principal_id);
create index if not exists idx_principal_memberships_user_id
  on public.principal_memberships (user_id);
create unique index if not exists principal_memberships_one_default_per_user
  on public.principal_memberships (user_id)
  where is_default and status = 'active' and deleted_at is null;
create index if not exists idx_bilateral_workspace_grants_grantor_nonprofit_id
  on public.bilateral_workspace_grants (grantor_nonprofit_id);
create index if not exists idx_bilateral_workspace_grants_grantee_principal_id
  on public.bilateral_workspace_grants (grantee_principal_id);
create index if not exists idx_bilateral_workspace_grants_created_by
  on public.bilateral_workspace_grants (created_by);
create index if not exists idx_stakeholder_invite_links_issuer_nonprofit_id
  on public.stakeholder_invite_links (issuer_nonprofit_id);
create index if not exists idx_stakeholder_invite_links_issuer_principal_id
  on public.stakeholder_invite_links (issuer_principal_id);
create index if not exists idx_stakeholder_invite_links_accepted_by
  on public.stakeholder_invite_links (accepted_by);
create index if not exists idx_stakeholder_invite_links_accepted_principal_id
  on public.stakeholder_invite_links (accepted_principal_id);
create index if not exists idx_stakeholder_invite_links_created_by
  on public.stakeholder_invite_links (created_by);

-- ---------------------------------------------------------------------------
-- 3. SECURITY INVOKER helpers (caller's own rows only)
-- ---------------------------------------------------------------------------

create or replace function public.is_principal_member(p_principal_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.principal_memberships pm
    where pm.principal_id = p_principal_id
      and pm.user_id = (select auth.uid())
      and pm.status = 'active'
      and pm.deleted_at is null
  );
$$;

create or replace function public.is_principal_admin(p_principal_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.principal_memberships pm
    where pm.principal_id = p_principal_id
      and pm.user_id = (select auth.uid())
      and pm.status = 'active'
      and pm.deleted_at is null
      and pm.role_tier in ('owner', 'admin')
  );
$$;

create or replace function public.is_principal_owner(p_principal_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.principal_memberships pm
    where pm.principal_id = p_principal_id
      and pm.user_id = (select auth.uid())
      and pm.status = 'active'
      and pm.deleted_at is null
      and pm.role_tier = 'owner'
  );
$$;

-- Active nonprofit membership by either table, or ownership, the canonical repo pattern.
create or replace function public.stakeholder_is_nonprofit_member(p_nonprofit_id text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select p_nonprofit_id is not null and (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
    or exists (
      select 1 from public.nonprofits n
      where n.id = p_nonprofit_id
        and n.owner_id = (select auth.uid())
    )
  );
$$;

-- Owner or admin of a nonprofit: active owner/admin row in nonprofit_admins or nonprofits.owner_id.
create or replace function public.stakeholder_is_nonprofit_admin(p_nonprofit_id text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select p_nonprofit_id is not null and (
    exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and lower(coalesce(a.role, '')) in ('owner', 'admin')
    )
    or exists (
      select 1 from public.nonprofits n
      where n.id = p_nonprofit_id
        and n.owner_id = (select auth.uid())
    )
  );
$$;

revoke all on function public.is_principal_member(uuid) from public, anon, authenticated, service_role;
revoke all on function public.is_principal_admin(uuid) from public, anon, authenticated, service_role;
revoke all on function public.is_principal_owner(uuid) from public, anon, authenticated, service_role;
revoke all on function public.stakeholder_is_nonprofit_member(text) from public, anon, authenticated, service_role;
revoke all on function public.stakeholder_is_nonprofit_admin(text) from public, anon, authenticated, service_role;
grant execute on function public.is_principal_member(uuid) to authenticated, service_role;
grant execute on function public.is_principal_admin(uuid) to authenticated, service_role;
grant execute on function public.is_principal_owner(uuid) to authenticated, service_role;
grant execute on function public.stakeholder_is_nonprofit_member(text) to authenticated, service_role;
grant execute on function public.stakeholder_is_nonprofit_admin(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. RLS, grants, policies
-- ---------------------------------------------------------------------------

alter table public.stakeholder_principals enable row level security;
alter table public.principal_memberships enable row level security;
alter table public.bilateral_workspace_grants enable row level security;
alter table public.stakeholder_invite_links enable row level security;

revoke all on table public.stakeholder_principals from public, anon, authenticated, service_role;
revoke all on table public.principal_memberships from public, anon, authenticated, service_role;
revoke all on table public.bilateral_workspace_grants from public, anon, authenticated, service_role;
revoke all on table public.stakeholder_invite_links from public, anon, authenticated, service_role;

grant select, insert on table public.stakeholder_principals to authenticated;
grant update (display_name, slug, ein, domain, metadata)
  on table public.stakeholder_principals to authenticated;
grant select, insert on table public.principal_memberships to authenticated;
grant update (is_default) on table public.principal_memberships to authenticated;
grant select, insert on table public.bilateral_workspace_grants to authenticated;
grant update (status, granted_scopes, expires_at)
  on table public.bilateral_workspace_grants to authenticated;
grant select, insert on table public.stakeholder_invite_links to authenticated;
grant update (expires_at) on table public.stakeholder_invite_links to authenticated;
grant select, insert, update, delete on table public.stakeholder_principals to service_role;
grant select, insert, update, delete on table public.principal_memberships to service_role;
grant select, insert, update, delete on table public.bilateral_workspace_grants to service_role;
grant select, insert, update, delete on table public.stakeholder_invite_links to service_role;

create trigger stakeholder_principals_updated_at
  before update on public.stakeholder_principals
  for each row execute function public.update_updated_at_column();
create trigger principal_memberships_updated_at
  before update on public.principal_memberships
  for each row execute function public.update_updated_at_column();
create trigger bilateral_workspace_grants_updated_at
  before update on public.bilateral_workspace_grants
  for each row execute function public.update_updated_at_column();
create trigger stakeholder_invite_links_updated_at
  before update on public.stakeholder_invite_links
  for each row execute function public.update_updated_at_column();

-- stakeholder_principals
create policy stakeholder_principals_select on public.stakeholder_principals
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.is_principal_member(id)
      or created_by = (select auth.uid())
      or exists (
        select 1 from public.bilateral_workspace_grants g
        where g.grantee_principal_id = stakeholder_principals.id
          and g.status in ('pending', 'active')
          and g.deleted_at is null
          and public.stakeholder_is_nonprofit_member(g.grantor_nonprofit_id)
      )
    )
  );

create policy stakeholder_principals_insert on public.stakeholder_principals
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (linked_nonprofit_id is null or public.stakeholder_is_nonprofit_admin(linked_nonprofit_id))
  );

create policy stakeholder_principals_update on public.stakeholder_principals
  for update to authenticated
  using (public.is_principal_admin(id))
  with check (public.is_principal_admin(id));

-- principal_memberships
create policy principal_memberships_select_own on public.principal_memberships
  for select to authenticated
  using (user_id = (select auth.uid()) and deleted_at is null);

create policy principal_memberships_insert on public.principal_memberships
  for insert to authenticated
  with check (
    (
      user_id = (select auth.uid())
      and role_tier = 'owner'
      and status = 'active'
      and exists (
        select 1 from public.stakeholder_principals p
        where p.id = principal_memberships.principal_id
          and p.created_by = (select auth.uid())
      )
    )
    or (
      public.is_principal_admin(principal_id)
      and status in ('invited', 'active')
      and (role_tier <> 'owner' or public.is_principal_owner(principal_id))
    )
  );

create policy principal_memberships_update_own_default on public.principal_memberships
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- bilateral_workspace_grants
create policy bilateral_workspace_grants_select on public.bilateral_workspace_grants
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.is_principal_member(grantee_principal_id)
      or public.stakeholder_is_nonprofit_member(grantor_nonprofit_id)
    )
  );

create policy bilateral_workspace_grants_insert on public.bilateral_workspace_grants
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.stakeholder_is_nonprofit_admin(grantor_nonprofit_id)
  );

create policy bilateral_workspace_grants_update on public.bilateral_workspace_grants
  for update to authenticated
  using (public.stakeholder_is_nonprofit_admin(grantor_nonprofit_id))
  with check (public.stakeholder_is_nonprofit_admin(grantor_nonprofit_id));

-- stakeholder_invite_links
create policy stakeholder_invite_links_select on public.stakeholder_invite_links
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_is_nonprofit_admin(issuer_nonprofit_id)
      or (issuer_principal_id is not null and public.is_principal_admin(issuer_principal_id))
      or accepted_by = (select auth.uid())
    )
  );

create policy stakeholder_invite_links_insert on public.stakeholder_invite_links
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and accepted_by is null
    and accepted_principal_id is null
    and accepted_at is null
    and expires_at > now()
    and expires_at <= now() + interval '30 days'
    and (issuer_nonprofit_id is null or public.stakeholder_is_nonprofit_admin(issuer_nonprofit_id))
    and (issuer_principal_id is null or public.is_principal_admin(issuer_principal_id))
    and (
      relationship_kind <> 'principal_membership'
      or (issuer_nonprofit_id is null and issuer_principal_id is not null)
    )
  );

create policy stakeholder_invite_links_expire on public.stakeholder_invite_links
  for update to authenticated
  using (
    accepted_by is null
    and (
      public.stakeholder_is_nonprofit_admin(issuer_nonprofit_id)
      or (issuer_principal_id is not null and public.is_principal_admin(issuer_principal_id))
    )
  )
  with check (accepted_by is null);

-- ---------------------------------------------------------------------------
-- 5. RPCs
-- ---------------------------------------------------------------------------

-- Atomic multi-hat switch: clear the old default, set the new one. Caller's rows only.
create or replace function public.set_default_principal_membership(p_membership_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'set_default_principal_membership: not signed in' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.principal_memberships pm
    where pm.id = p_membership_id and pm.user_id = v_uid and pm.status = 'active'
  ) then
    return false;
  end if;
  update public.principal_memberships
     set is_default = false
   where user_id = v_uid and is_default and id <> p_membership_id;
  update public.principal_memberships
     set is_default = true
   where id = p_membership_id and user_id = v_uid;
  return true;
end;
$$;

revoke all on function public.set_default_principal_membership(uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_default_principal_membership(uuid) to authenticated, service_role;

-- Invite acceptance. SECURITY DEFINER because the invitee can neither read the invite nor
-- write the grantor's grant. Caller identity comes from auth.uid() only. The raw token is
-- hashed here; a caller who knows only a hash cannot accept.
create or replace function public.accept_stakeholder_invite_link(
  p_token text,
  p_principal_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_link public.stakeholder_invite_links%rowtype;
  v_principal_id uuid;
  v_grant_id uuid;
begin
  if v_uid is null then
    raise exception 'accept_stakeholder_invite_link: not signed in' using errcode = '42501';
  end if;
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 256 then
    raise exception 'accept_stakeholder_invite_link: invalid token' using errcode = '22023';
  end if;

  select * into v_link
    from public.stakeholder_invite_links l
   where l.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;

  if not found then
    raise exception 'accept_stakeholder_invite_link: invite not found' using errcode = 'P0002';
  end if;
  if v_link.accepted_by is not null then
    if v_link.accepted_by = v_uid then
      return jsonb_build_object(
        'invite_id', v_link.id, 'principal_id', v_link.accepted_principal_id,
        'relationship_kind', v_link.relationship_kind, 'granted_scopes', v_link.granted_scopes,
        'already_accepted', true
      );
    end if;
    raise exception 'accept_stakeholder_invite_link: invite already used' using errcode = '42501';
  end if;
  if v_link.expires_at <= now() then
    raise exception 'accept_stakeholder_invite_link: invite expired' using errcode = '42501';
  end if;
  if v_link.invited_email is not null
     and lower(coalesce((select auth.jwt()) ->> 'email', '')) <> lower(v_link.invited_email) then
    raise exception 'accept_stakeholder_invite_link: invite is for another email' using errcode = '42501';
  end if;

  if v_link.relationship_kind = 'principal_membership' then
    v_principal_id := v_link.issuer_principal_id;
    insert into public.principal_memberships (principal_id, user_id, role_tier, status)
    values (v_principal_id, v_uid, 'member', 'active')
    on conflict (principal_id, user_id) do update
      set status = 'active'
      where public.principal_memberships.status = 'invited';
    if not exists (
      select 1 from public.principal_memberships pm
      where pm.principal_id = v_principal_id and pm.user_id = v_uid
        and pm.status = 'active' and pm.deleted_at is null
    ) then
      raise exception 'accept_stakeholder_invite_link: membership was revoked' using errcode = '42501';
    end if;
  else
    if v_link.issuer_nonprofit_id is null or p_principal_id is null then
      raise exception 'accept_stakeholder_invite_link: a principal is required' using errcode = '22023';
    end if;
    if not exists (
      select 1
        from public.stakeholder_principals p
        join public.principal_memberships pm on pm.principal_id = p.id
       where p.id = p_principal_id
         and p.principal_kind = v_link.target_principal_kind
         and pm.user_id = v_uid
         and pm.status = 'active'
         and pm.deleted_at is null
         and p.deleted_at is null
         and pm.role_tier in ('owner', 'admin')
    ) then
      raise exception 'accept_stakeholder_invite_link: caller does not administer a matching principal'
        using errcode = '42501';
    end if;
    v_principal_id := p_principal_id;
    insert into public.bilateral_workspace_grants (
      grantor_nonprofit_id, grantee_principal_id, relationship_kind,
      granted_scopes, status, created_by
    )
    values (
      v_link.issuer_nonprofit_id, v_principal_id, v_link.relationship_kind,
      v_link.granted_scopes, 'active', v_link.created_by
    )
    on conflict (grantor_nonprofit_id, grantee_principal_id, relationship_kind) do update
      set status = 'active', granted_scopes = excluded.granted_scopes
    returning id into v_grant_id;
  end if;

  update public.stakeholder_invite_links
     set accepted_by = v_uid, accepted_principal_id = v_principal_id, accepted_at = now()
   where id = v_link.id;

  return jsonb_build_object(
    'invite_id', v_link.id, 'principal_id', v_principal_id, 'grant_id', v_grant_id,
    'relationship_kind', v_link.relationship_kind, 'granted_scopes', v_link.granted_scopes,
    'already_accepted', false
  );
end;
$$;

revoke all on function public.accept_stakeholder_invite_link(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.accept_stakeholder_invite_link(text, uuid) to authenticated, service_role;
