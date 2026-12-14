-- Enterprise SSO spine: map a DNS-verified email domain to an organisation.
--
-- Named org_sso_domains, NOT sso_domains, because GoTrue already owns auth.sso_domains.
-- That table maps a domain to a SAML provider and knows nothing about nonprofits. This one
-- carries the product-side facts: which org the domain belongs to, whether SSO is mandatory,
-- and what role a just-in-time provisioned member starts at.
--
-- Preflight and the introspection behind every choice here:
--   .claude/plans/2026-08-04-enterprise-sso/security-attestation.md
--
-- The load-bearing finding: can_manage_nonprofit_team_member (the WITH CHECK on
-- nonprofit_team INSERT) returns false when target_profile_id = auth.uid(). A user cannot
-- provision themselves, so JIT provisioning runs service-role in an edge function and derives
-- the org from the verified domain. Nothing here is reachable by a browser claiming an org id.

create table if not exists public.org_sso_domains (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits (id) on delete cascade,

  -- Lowercased bare email domain ("example.org"). No scheme, no @, no trailing dot.
  domain text not null,

  -- auth.sso_providers.id once an IdP is registered via the Management API. Null until then,
  -- which is the normal state between "org configured the domain" and "ops registered the IdP".
  -- Deliberately NOT a foreign key: auth.sso_providers is GoTrue-owned and a cross-schema FK
  -- into it would couple our migrations to their table's lifecycle.
  sso_provider_id uuid,

  -- DNS TXT proof of domain ownership. Without this an org could claim a domain it does not
  -- control and capture every future SSO login for it.
  verification_token text not null,
  verified_at timestamptz,

  -- Once true, password login is refused for addresses at this domain. This is the actual
  -- enterprise requirement; SSO that can be bypassed with a password is not SSO.
  require_sso boolean not null default false,

  -- Role a JIT-provisioned member starts at. Tier-capped below.
  default_role text not null default 'staff',

  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Soft delete, per the row contract. Every read path filters on this. A revoked domain that
  -- still authorised logins would be the worst possible failure of this table, so the filter
  -- lives in sso_domain_lookup and in provisionSsoMember rather than being left to callers.
  deleted_at timestamptz,

  -- Shape check. Keeps "@example.org", "https://example.org" and "EXAMPLE.ORG" out, so the
  -- lookup path can compare raw lowercased strings without normalising at read time.
  constraint org_sso_domains_domain_format check (
    domain = lower(domain)
    and domain !~ '[@/:[:space:]]'
    and domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
  ),

  -- Escalation floor. tier 0 = owner/executive_director/board_chair, tier 1 = admin/board_member.
  -- Allowing either here would turn "controls a mailbox at this domain" into "controls the
  -- organisation" for anyone who can register an address there. Enforced in the database
  -- rather than in TypeScript because TypeScript is not what an attacker talks to.
  constraint org_sso_domains_default_role_floor check (
    public.nonprofit_team_role_tier(default_role) >= 2
    and public.nonprofit_team_role_tier(default_role) < 99
  )
);

-- A live domain resolves to exactly one organisation, globally. Without this, two orgs could
-- each claim "example.org" and the login router would have to guess which one a user belongs to.
--
-- Partial on deleted_at, deliberately: a plain UNIQUE would mean that soft-deleting a domain
-- permanently burns it, so an org that removed a domain by mistake could never re-add it, and
-- neither could a different org after a genuine transfer.
create unique index if not exists org_sso_domains_domain_live_key
  on public.org_sso_domains (domain)
  where deleted_at is null;

create index if not exists org_sso_domains_nonprofit_id_idx
  on public.org_sso_domains (nonprofit_id)
  where deleted_at is null;

comment on table public.org_sso_domains is
  'DNS-verified email domain to nonprofit mapping for SAML SSO. Distinct from GoTrue''s auth.sso_domains, which maps domains to IdPs and has no notion of an organisation.';
comment on column public.org_sso_domains.require_sso is
  'When true, password login is refused for this domain. Only honoured once verified_at is set.';
comment on column public.org_sso_domains.default_role is
  'Role for JIT-provisioned members. CHECK-constrained to tier >= 2 so JIT can never mint an owner or admin.';

alter table public.org_sso_domains enable row level security;

-- ---------------------------------------------------------------------------
-- can_manage_org_sso: may the caller change this org's SSO configuration?
--
-- Defined before the policies that call it: Postgres resolves the function at policy-creation
-- time, so declaring it afterwards fails with "function does not exist".
--
-- Mirrors the tier logic of can_manage_nonprofit_team_member but without the target-member
-- arguments, which do not apply to a config row. Kept as its own function so the policies read
-- as a sentence and so there is one place to change the tier floor.
-- ---------------------------------------------------------------------------
create or replace function public.can_manage_org_sso(target_nonprofit_id text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  actor_tier integer;
begin
  if auth.uid() is null then return false; end if;
  if public.is_admin() then return true; end if;

  select public.nonprofit_team_role_tier(nt.role)
    into actor_tier
  from public.nonprofit_team nt
  where nt.nonprofit_id = target_nonprofit_id
    and nt.profile_id = auth.uid()
    and nt.status = 'active'
  order by nt.joined_at asc nulls last
  limit 1;

  -- The org owner may configure SSO even with no team row of their own, which is the state a
  -- freshly created organisation is in.
  if actor_tier is null and exists (
    select 1 from public.nonprofits n
    where n.id = target_nonprofit_id and n.owner_id = auth.uid()
  ) then
    actor_tier := 0;
  end if;

  return actor_tier is not null and actor_tier <= 1;
end;
$$;

revoke all on function public.can_manage_org_sso(text) from public, anon;
grant execute on function public.can_manage_org_sso(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Policies. Written per verb, never FOR ALL.
--
-- FOR ALL on a table carrying require_sso and default_role would fail SEC-01, and correctly:
-- those are authority columns. The prevent_profile_privilege_escalation incident was a guard
-- that watched one verb while the policy granted four.
-- ---------------------------------------------------------------------------

drop policy if exists org_sso_domains_select on public.org_sso_domains;
create policy org_sso_domains_select
  on public.org_sso_domains
  for select
  to authenticated
  using (public.can_access_nonprofit_id(nonprofit_id));

-- Writes are restricted to tier <= 1 (owner / executive_director / board_chair / admin) of the
-- owning org. is_admin() short-circuits for platform staff, matching every other table here.
drop policy if exists org_sso_domains_insert on public.org_sso_domains;
create policy org_sso_domains_insert
  on public.org_sso_domains
  for insert
  to authenticated
  with check (public.can_manage_org_sso(nonprofit_id));

drop policy if exists org_sso_domains_update on public.org_sso_domains;
create policy org_sso_domains_update
  on public.org_sso_domains
  for update
  to authenticated
  using (public.can_manage_org_sso(nonprofit_id))
  with check (public.can_manage_org_sso(nonprofit_id));

drop policy if exists org_sso_domains_delete on public.org_sso_domains;
create policy org_sso_domains_delete
  on public.org_sso_domains
  for delete
  to authenticated
  using (public.can_manage_org_sso(nonprofit_id));

-- ---------------------------------------------------------------------------
-- sso_domain_lookup: the pre-authentication login-router probe.
--
-- INTENTIONALLY PUBLIC. The login screen must decide whether to render a password field
-- before anyone is authenticated, so this has to be callable by anon.
--
-- Why SECURITY DEFINER rather than an anon RLS policy: RLS is row-level, so any policy that
-- let anon see the row would also expose verification_token. This returns two booleans and
-- nothing else.
--
-- Enumeration resistance: exact match only, at most one row, no prefix or pattern matching,
-- and no org identifier in the result. An attacker who already knows the domain learns that
-- the org uses SSO, which is what every SSO login form in the industry discloses.
--
-- Needs a scripts/audit/security_allowlist.json entry with a named human and an expiry.
-- SEC-02 flags anon-executable definer functions without an authorization helper, and it is
-- right to flag this one; the allowlist entry is where the "why it is safe" sentence lives.
-- ---------------------------------------------------------------------------
create or replace function public.sso_domain_lookup(p_domain text)
returns table (sso_available boolean, sso_required boolean)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select
    (d.verified_at is not null and d.sso_provider_id is not null) as sso_available,
    (d.verified_at is not null and d.require_sso) as sso_required
  from public.org_sso_domains d
  where d.domain = lower(trim(coalesce(p_domain, '')))
    and d.deleted_at is null
  limit 1;
$$;

revoke all on function public.sso_domain_lookup(text) from public;
grant execute on function public.sso_domain_lookup(text) to anon, authenticated;

comment on function public.sso_domain_lookup(text) is
  'Pre-auth login router probe. Intentionally anon-executable. Exact match only, returns two booleans, never the org id or the verification token.';

-- updated_at maintenance, matching the repo convention.
create or replace function public.touch_org_sso_domains()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists org_sso_domains_touch on public.org_sso_domains;
create trigger org_sso_domains_touch
  before update on public.org_sso_domains
  for each row execute function public.touch_org_sso_domains();
