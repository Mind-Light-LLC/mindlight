-- Name the enterprise identity provider without creating provider-specific auth paths.
-- GoTrue continues to own SAML metadata and credentials. This product table stores only
-- the safe provider classification needed by administrators and the pre-auth login router.

alter table public.org_sso_domains
  add column if not exists provider_kind text not null default 'generic_saml';

alter table public.org_sso_domains
  drop constraint if exists org_sso_domains_provider_kind_check;

alter table public.org_sso_domains
  add constraint org_sso_domains_provider_kind_check check (
    provider_kind in ('microsoft_entra', 'google_workspace', 'okta', 'generic_saml')
  );

comment on column public.org_sso_domains.provider_kind is
  'Closed provider classification for login routing and administrator setup. Credentials and SAML metadata remain in GoTrue.';

-- Identity configuration is an administrator surface. Ordinary organization members do not
-- need the provider ID, DNS token, enforcement policy, or default provisioning role.
drop policy if exists org_sso_domains_select on public.org_sso_domains;
create policy org_sso_domains_select
  on public.org_sso_domains
  for select
  to authenticated
  using (public.can_manage_org_sso(nonprofit_id));

-- This function is intentionally public because it runs before authentication. It returns
-- only exact-domain routing facts. Organization IDs, provider IDs, metadata, verification
-- tokens, and administrator contacts remain protected by RLS.
drop function if exists public.sso_domain_lookup(text);

create function public.sso_domain_lookup(p_domain text)
returns table (
  sso_available boolean,
  sso_required boolean,
  provider_kind text
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select
    (d.verified_at is not null and d.sso_provider_id is not null) as sso_available,
    (d.verified_at is not null and d.sso_provider_id is not null and d.require_sso) as sso_required,
    case
      when d.verified_at is not null and d.sso_provider_id is not null then d.provider_kind
      else null
    end as provider_kind
  from public.org_sso_domains d
  where d.domain = lower(trim(coalesce(p_domain, '')))
    and d.deleted_at is null
  limit 1;
$$;

revoke all on function public.sso_domain_lookup(text) from public;
grant execute on function public.sso_domain_lookup(text) to anon, authenticated;

comment on function public.sso_domain_lookup(text) is
  'Pre-auth exact-domain router. Returns availability, enforcement, and a closed provider kind. Never returns organization identity, provider IDs, metadata, or verification tokens.';
