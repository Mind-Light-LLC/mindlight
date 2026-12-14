begin;

drop policy if exists org_sso_domains_insert on public.org_sso_domains;
revoke insert on table public.org_sso_domains from authenticated;

create table public.org_sso_domain_verification_receipts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  domain_id uuid not null references public.org_sso_domains(id) on delete restrict,
  nonprofit_id text not null references public.nonprofits(id) on delete restrict,
  requested_by uuid not null references auth.users(id) on delete restrict,
  status text not null check (status in ('verified', 'not_found', 'mismatch', 'resolver_unavailable')),
  checked_name text not null,
  resolver_results jsonb not null default '[]'::jsonb,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text
);

comment on table public.org_sso_domain_verification_receipts is
  'Permanent, append-only evidence for organization domain ownership checks.';

alter table public.org_sso_domain_verification_receipts enable row level security;

create policy org_sso_verification_receipts_select
  on public.org_sso_domain_verification_receipts
  for select to authenticated
  using (public.can_manage_org_sso(nonprofit_id));

revoke all on table public.org_sso_domain_verification_receipts from public, anon, authenticated;
grant select on table public.org_sso_domain_verification_receipts to authenticated;
grant select, insert on table public.org_sso_domain_verification_receipts to service_role;

create index org_sso_verification_receipts_domain_idx
  on public.org_sso_domain_verification_receipts (domain_id, checked_at desc);

create or replace function public.guard_org_sso_server_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' and tg_op = 'INSERT' then
    raise exception 'Domain verification records must be created by the server';
  end if;
  if auth.role() <> 'service_role' and tg_op = 'UPDATE' and (
    new.verification_token is distinct from old.verification_token or
    new.verified_at is distinct from old.verified_at or
    new.sso_provider_id is distinct from old.sso_provider_id
  ) then
    raise exception 'Domain verification fields are server-managed';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_org_sso_server_fields() from public, anon, authenticated;
grant execute on function public.guard_org_sso_server_fields() to service_role;

drop trigger if exists guard_org_sso_server_fields on public.org_sso_domains;
create trigger guard_org_sso_server_fields
before insert or update on public.org_sso_domains
for each row execute function public.guard_org_sso_server_fields();

commit;
