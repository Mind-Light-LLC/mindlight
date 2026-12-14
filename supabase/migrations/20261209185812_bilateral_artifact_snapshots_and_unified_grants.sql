-- 20261209185812_bilateral_artifact_snapshots_and_unified_grants.sql
--
-- Wave 2 Cell 2B: Bilateral Artifact Snapshot Spine and Unified Grant/GMS Linkage
-- (D-2026-12-09a, dark-gated under multi_stakeholder_orchestration_v1).
--
-- Creates public.bilateral_artifact_snapshots as an immutable, SHA-256 content-addressed
-- artifact exchange spine between an issuing nonprofit or stakeholder principal and an
-- optional counterparty principal, and links both off-platform grant applications
-- (public.nonprofit_grant_applications) and on-platform bilateral foundation RFP
-- submissions (public.foundation_rfp_submissions) to the frozen snapshot.
--
-- Security and schema rules:
--   * Full ROW_CONTRACT compliance (id, tenant_id, source_system, source_record_id,
--     created_at, updated_at, deleted_at).
--   * Every foreign key column has an unconditional B-tree index.
--   * RLS is enabled and forced; born-open privileges are revoked from public, anon,
--     authenticated, and service_role; authenticated receives SELECT, INSERT, UPDATE only;
--     service_role receives ALL.
--   * Asymmetric bilateral RLS: issuer members see all non-deleted rows; counterparty
--     members see ONLY visibility_state = 'shared_bilateral' and deleted_at is null
--     (never draft, frozen_private, or revoked).
--   * Trigger-enforced payload immutability once frozen, shared, or revoked.
--   * Additive SQL only, zero em dashes, and no top-level transaction wrapper.

-- ---------------------------------------------------------------------------
-- 1. public.bilateral_artifact_snapshots
-- ---------------------------------------------------------------------------

create table if not exists public.bilateral_artifact_snapshots (
  id uuid primary key default gen_random_uuid(),
  issuer_nonprofit_id text references public.nonprofits(id) on delete cascade,
  issuer_principal_id uuid references public.stakeholder_principals(id) on delete cascade,
  counterparty_principal_id uuid references public.stakeholder_principals(id) on delete set null,
  tenant_id text not null
    generated always as (coalesce(issuer_nonprofit_id, issuer_principal_id::text)) stored,
  artifact_kind text not null
    constraint bilateral_artifact_snapshots_kind_check
    check (artifact_kind in (
      'formal_letter_loi',
      'full_grant_proposal',
      'financial_schedule',
      'funder_progress_report',
      'board_packet',
      'annual_impact_report',
      'data_room_bundle'
    )),
  visibility_state text not null default 'draft'
    constraint bilateral_artifact_snapshots_visibility_check
    check (visibility_state in ('draft', 'frozen_private', 'shared_bilateral', 'revoked')),
  title text not null
    constraint bilateral_artifact_snapshots_title_length
    check (char_length(btrim(title)) between 1 and 240),
  version_number integer not null default 1
    constraint bilateral_artifact_snapshots_version_positive
    check (version_number >= 1),
  canonical_document_ast jsonb not null default '{}'::jsonb
    constraint bilateral_artifact_snapshots_ast_object
    check (jsonb_typeof(canonical_document_ast) = 'object'),
  structured_schedules jsonb not null default '{}'::jsonb
    constraint bilateral_artifact_snapshots_schedules_object
    check (jsonb_typeof(structured_schedules) = 'object'),
  attachment_manifest jsonb not null default '[]'::jsonb
    constraint bilateral_artifact_snapshots_attachments_array
    check (jsonb_typeof(attachment_manifest) = 'array'),
  content_sha256 text not null
    constraint bilateral_artifact_snapshots_sha256_format
    check (content_sha256 ~ '^[0-9a-f]{64}$'),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  shared_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint bilateral_artifact_snapshots_has_issuer
    check (issuer_nonprofit_id is not null or issuer_principal_id is not null),
  constraint bilateral_artifact_snapshots_approval_required
    check (visibility_state = 'draft' or (approved_by is not null and approved_at is not null)),
  constraint bilateral_artifact_snapshots_shared_requires_counterparty
    check (
      visibility_state <> 'shared_bilateral'
      or (counterparty_principal_id is not null and shared_at is not null)
    )
);

comment on table public.bilateral_artifact_snapshots is
  'Content-addressed bilateral artifact snapshots (LOIs, grant proposals, financial schedules, progress reports, board packets, impact reports, data room bundles). Immutable once frozen; visible to counterparty principals only while visibility_state = shared_bilateral.';

create index if not exists idx_bilateral_artifact_snapshots_issuer_nonprofit_id
  on public.bilateral_artifact_snapshots (issuer_nonprofit_id);
create index if not exists idx_bilateral_artifact_snapshots_issuer_principal_id
  on public.bilateral_artifact_snapshots (issuer_principal_id);
create index if not exists idx_bilateral_artifact_snapshots_counterparty_principal_id
  on public.bilateral_artifact_snapshots (counterparty_principal_id);
create index if not exists idx_bilateral_artifact_snapshots_approved_by
  on public.bilateral_artifact_snapshots (approved_by);
create index if not exists idx_bilateral_artifact_snapshots_counterparty_visibility
  on public.bilateral_artifact_snapshots (counterparty_principal_id, visibility_state);

-- ---------------------------------------------------------------------------
-- 2. Immutability and updated_at triggers
-- ---------------------------------------------------------------------------

create or replace function public.enforce_bilateral_artifact_snapshot_immutability()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- At freeze time (draft -> non-draft), prevent forging another user's approval under authenticated sessions.
  if old.visibility_state = 'draft' and new.visibility_state <> 'draft' then
    if (select auth.uid()) is not null and new.approved_by is distinct from (select auth.uid()) then
      raise exception 'approved_by must match the authenticated user freezing the snapshot'
        using errcode = '23514';
    end if;
  end if;

  -- Once frozen, shared, or revoked, content payload, hash, provenance, and approval metadata are immutable.
  if old.visibility_state in ('frozen_private', 'shared_bilateral', 'revoked') then
    if new.canonical_document_ast is distinct from old.canonical_document_ast
      or new.structured_schedules is distinct from old.structured_schedules
      or new.attachment_manifest is distinct from old.attachment_manifest
      or new.content_sha256 is distinct from old.content_sha256
    then
      raise exception 'Frozen or shared bilateral artifact snapshot payload and content_sha256 are immutable'
        using errcode = '23514';
    end if;

    if new.issuer_nonprofit_id is distinct from old.issuer_nonprofit_id
      or new.issuer_principal_id is distinct from old.issuer_principal_id
      or new.artifact_kind is distinct from old.artifact_kind
      or new.title is distinct from old.title
      or new.version_number is distinct from old.version_number
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
    then
      raise exception 'Frozen or shared bilateral artifact snapshot identity and approval columns are immutable'
        using errcode = '23514';
    end if;

    if new.visibility_state = 'draft' then
      raise exception 'A frozen, shared, or revoked bilateral artifact snapshot cannot revert to draft'
        using errcode = '23514';
    end if;
  end if;

  if old.visibility_state = 'shared_bilateral' then
    if new.visibility_state = 'frozen_private' then
      raise exception 'A shared bilateral artifact snapshot cannot revert to frozen_private; use revoked'
        using errcode = '23514';
    end if;
    if new.counterparty_principal_id is distinct from old.counterparty_principal_id then
      raise exception 'Shared bilateral artifact snapshot counterparty_principal_id cannot be reassigned'
        using errcode = '23514';
    end if;
  end if;

  if old.visibility_state = 'revoked' then
    if new.visibility_state <> 'revoked' then
      raise exception 'A revoked bilateral artifact snapshot cannot be un-revoked; freeze a new version instead'
        using errcode = '23514';
    end if;
    if new.counterparty_principal_id is distinct from old.counterparty_principal_id then
      raise exception 'Revoked bilateral artifact snapshot counterparty_principal_id is immutable'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_bilateral_artifact_snapshot_immutability()
  from public, anon, authenticated, service_role;
grant execute on function public.enforce_bilateral_artifact_snapshot_immutability()
  to authenticated, service_role;

drop trigger if exists bilateral_artifact_snapshots_enforce_immutability
  on public.bilateral_artifact_snapshots;
create trigger bilateral_artifact_snapshots_enforce_immutability
  before update on public.bilateral_artifact_snapshots
  for each row execute function public.enforce_bilateral_artifact_snapshot_immutability();

drop trigger if exists bilateral_artifact_snapshots_touch_updated_at
  on public.bilateral_artifact_snapshots;
create trigger bilateral_artifact_snapshots_touch_updated_at
  before update on public.bilateral_artifact_snapshots
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 3. RLS and privileges on public.bilateral_artifact_snapshots
-- ---------------------------------------------------------------------------

alter table public.bilateral_artifact_snapshots enable row level security;
alter table public.bilateral_artifact_snapshots force row level security;

revoke all on table public.bilateral_artifact_snapshots
  from public, anon, authenticated, service_role;
grant select, insert, update on table public.bilateral_artifact_snapshots to authenticated;
grant all on table public.bilateral_artifact_snapshots to service_role;

drop policy if exists bilateral_artifact_snapshots_select on public.bilateral_artifact_snapshots;
create policy bilateral_artifact_snapshots_select
  on public.bilateral_artifact_snapshots
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      (
        issuer_nonprofit_id is not null
        and public.stakeholder_is_nonprofit_member(issuer_nonprofit_id)
      )
      or (
        issuer_principal_id is not null
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = bilateral_artifact_snapshots.issuer_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
        )
      )
      or (
        visibility_state = 'shared_bilateral'
        and counterparty_principal_id is not null
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = bilateral_artifact_snapshots.counterparty_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
        )
      )
    )
  );

drop policy if exists bilateral_artifact_snapshots_insert on public.bilateral_artifact_snapshots;
create policy bilateral_artifact_snapshots_insert
  on public.bilateral_artifact_snapshots
  for insert
  to authenticated
  with check (
    deleted_at is null
    and (issuer_nonprofit_id is not null or issuer_principal_id is not null)
    and (
      issuer_nonprofit_id is null
      or public.stakeholder_is_nonprofit_member(issuer_nonprofit_id)
    )
    and (
      issuer_principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_artifact_snapshots.issuer_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
    )
    and (approved_by is null or approved_by = (select auth.uid()))
  );

drop policy if exists bilateral_artifact_snapshots_update on public.bilateral_artifact_snapshots;
create policy bilateral_artifact_snapshots_update
  on public.bilateral_artifact_snapshots
  for update
  to authenticated
  using (
    deleted_at is null
    and (issuer_nonprofit_id is not null or issuer_principal_id is not null)
    and (
      issuer_nonprofit_id is null
      or public.stakeholder_is_nonprofit_member(issuer_nonprofit_id)
    )
    and (
      issuer_principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_artifact_snapshots.issuer_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
    )
  )
  with check (
    (issuer_nonprofit_id is not null or issuer_principal_id is not null)
    and (
      issuer_nonprofit_id is null
      or public.stakeholder_is_nonprofit_member(issuer_nonprofit_id)
    )
    and (
      issuer_principal_id is null
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_artifact_snapshots.issuer_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Unified Grant Application & Foundation GMS Snapshot Linkage Columns
-- ---------------------------------------------------------------------------

alter table public.nonprofit_grant_applications
  add column if not exists funder_principal_id uuid
  references public.stakeholder_principals(id) on delete set null;

create index if not exists idx_nonprofit_grant_applications_funder_principal_id
  on public.nonprofit_grant_applications (funder_principal_id);

alter table public.nonprofit_grant_applications
  add column if not exists latest_snapshot_id uuid
  references public.bilateral_artifact_snapshots(id) on delete set null;

create index if not exists idx_nonprofit_grant_applications_latest_snapshot_id
  on public.nonprofit_grant_applications (latest_snapshot_id);

alter table public.foundation_rfp_submissions
  add column if not exists artifact_snapshot_id uuid
  references public.bilateral_artifact_snapshots(id) on delete set null;

create index if not exists idx_foundation_rfp_submissions_artifact_snapshot_id
  on public.foundation_rfp_submissions (artifact_snapshot_id);
