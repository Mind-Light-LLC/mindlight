-- 20261209184114_org_document_style_and_voice_profiles.sql
--
-- Organization and stakeholder principal document house style and voice profiles.
--
-- WHY THIS EXISTS.
-- Stores per-nonprofit and per-stakeholder-principal document style tokens
-- (page size, margins, typography, letterhead layout, palette, table style,
-- zero-fingerprint posture) alongside organizational voice profiles and
-- extraction provenance.
--
-- AI-derived style and voice candidates extracted from uploaded past reports or
-- grant narratives land as status = 'draft_review' with full provenance and
-- never activate automatically; a named human admin or approver must review and
-- explicitly confirm (status = 'confirmed', stamping confirmed_by and
-- confirmed_at) before export builders adopt the profile.
--
-- Additive only: one new ROW_CONTRACT-compliant table, B-tree indexes on every
-- foreign key and tenant lookup, updated_at trigger, RLS enabled and forced,
-- born-open privileges revoked, and strict SELECT/INSERT/UPDATE policies.

create table if not exists public.principal_document_profiles (
  id uuid primary key default gen_random_uuid(),
  principal_id uuid references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (coalesce(nonprofit_id, principal_id::text)) stored,
  profile_label text not null default 'Default House Style'
    constraint principal_document_profiles_label_length
    check (char_length(btrim(profile_label)) between 1 and 160),
  is_default boolean not null default true,
  status text not null default 'draft_review'
    constraint principal_document_profiles_status_check
    check (status in ('draft_review', 'confirmed', 'archived')),
  style_tokens jsonb not null default '{}'::jsonb
    constraint principal_document_profiles_style_tokens_object
    check (jsonb_typeof(style_tokens) = 'object'),
  voice_profile jsonb not null default '{}'::jsonb
    constraint principal_document_profiles_voice_profile_object
    check (jsonb_typeof(voice_profile) = 'object'),
  provenance jsonb not null default '{}'::jsonb
    constraint principal_document_profiles_provenance_object
    check (jsonb_typeof(provenance) = 'object'),
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint principal_document_profiles_scope_present
    check (principal_id is not null or nonprofit_id is not null),
  constraint principal_document_profiles_confirmed_timestamp
    check (status <> 'confirmed' or confirmed_at is not null)
);

comment on table public.principal_document_profiles is
  'Per-nonprofit and per-principal document style tokens, organizational voice profile, and human-confirmed provenance.';

create index if not exists idx_principal_document_profiles_principal_id
  on public.principal_document_profiles (principal_id);

create index if not exists idx_principal_document_profiles_nonprofit_id
  on public.principal_document_profiles (nonprofit_id);

create index if not exists idx_principal_document_profiles_confirmed_by
  on public.principal_document_profiles (confirmed_by);

create index if not exists idx_principal_document_profiles_tenant_status
  on public.principal_document_profiles (tenant_id, status);

create trigger trg_principal_document_profiles_updated_at
  before update on public.principal_document_profiles
  for each row execute function public.update_updated_at_column();

alter table public.principal_document_profiles enable row level security;
alter table public.principal_document_profiles force row level security;

revoke all on table public.principal_document_profiles
  from public, anon, authenticated, service_role;

grant select, insert, update on table public.principal_document_profiles to authenticated;
grant all on table public.principal_document_profiles to service_role;

create policy principal_document_profiles_select
  on public.principal_document_profiles
  for select
  to authenticated
  using (
    (principal_id is not null or nonprofit_id is not null)
    and (
      nonprofit_id is null
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
    and (
      principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = principal_document_profiles.principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
    )
  );

create policy principal_document_profiles_insert
  on public.principal_document_profiles
  for insert
  to authenticated
  with check (
    (principal_id is not null or nonprofit_id is not null)
    and (
      nonprofit_id is null
      or public.stakeholder_is_nonprofit_admin(nonprofit_id)
    )
    and (
      principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = principal_document_profiles.principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
    and (confirmed_by is null or confirmed_by = (select auth.uid()))
    and (
      status <> 'confirmed'
      or (confirmed_by = (select auth.uid()) and confirmed_at is not null)
    )
  );

create policy principal_document_profiles_update
  on public.principal_document_profiles
  for update
  to authenticated
  using (
    (principal_id is not null or nonprofit_id is not null)
    and (
      nonprofit_id is null
      or public.stakeholder_is_nonprofit_admin(nonprofit_id)
    )
    and (
      principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = principal_document_profiles.principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  )
  with check (
    (principal_id is not null or nonprofit_id is not null)
    and (
      nonprofit_id is null
      or public.stakeholder_is_nonprofit_admin(nonprofit_id)
    )
    and (
      principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = principal_document_profiles.principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
    and (status <> 'confirmed' or confirmed_at is not null)
  );
