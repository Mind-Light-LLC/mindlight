-- 20260907012909_onboarding_recovery_receipts.sql
--
-- Allocated by: npm run migrations:new -- onboarding_recovery_receipts
--
-- State what this changes and why. A migration is the one artifact a reader
-- cannot re-run to understand, so the header is the explanation.
--
-- Additive changes may land unattended. Anything destructive (drop, destructive
-- alter, backfill) waits for a person: see .claude/rules/multi-agent-factory.md.
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.
-- Authenticated onboarding recovery and permanent administrator decision receipts.

create table public.onboarding_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references auth.users(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  stage text not null check (stage in ('provisioning', 'access_pending')),
  nonprofit_id text references public.nonprofits(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  expires_at timestamptz not null default (now() + interval '30 days'),
  completed_at timestamptz,
  constraint onboarding_runs_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint onboarding_runs_payload_has_no_credentials check (
    not (payload ?| array[
      'otp', 'otpCode', 'otp_code', 'accessToken', 'access_token',
      'refreshToken', 'refresh_token', 'session', 'password'
    ])
  )
);

comment on table public.onboarding_runs is
  'One non-secret authenticated onboarding recovery record per user. Incomplete records expire after 30 days.';
comment on column public.onboarding_runs.payload is
  'Organization and operator form state only. OTP codes, sessions, and access tokens are forbidden by application contract.';

alter table public.onboarding_runs enable row level security;

create policy onboarding_runs_select_own
  on public.onboarding_runs for select to authenticated
  using (user_id = (select auth.uid()) and deleted_at is null and expires_at > now());

create policy onboarding_runs_insert_own
  on public.onboarding_runs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and tenant_id = (select auth.uid())
    and deleted_at is null
    and expires_at <= now() + interval '30 days'
  );

create policy onboarding_runs_update_own
  on public.onboarding_runs for update to authenticated
  using (user_id = (select auth.uid()) and tenant_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and tenant_id = (select auth.uid())
    and deleted_at is null
    and expires_at <= now() + interval '30 days'
  );

revoke all on table public.onboarding_runs from public, anon, authenticated;
grant select, insert, update on table public.onboarding_runs to authenticated;

create index onboarding_runs_expiry_idx
  on public.onboarding_runs (expires_at)
  where completed_at is null;

create table public.onboarding_approval_receipts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  source_kind text not null check (source_kind in ('join_request', 'nonprofit_claim')),
  source_id uuid not null,
  nonprofit_id text references public.nonprofits(id) on delete set null,
  subject_user_id uuid references auth.users(id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewer_display_name text,
  decided_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  unique (source_kind, source_id)
);

comment on table public.onboarding_approval_receipts is
  'Permanent, append-only snapshots of administrator approve or deny decisions during onboarding.';

alter table public.onboarding_approval_receipts enable row level security;

create policy onboarding_approval_receipts_select_scoped
  on public.onboarding_approval_receipts for select to authenticated
  using (
    subject_user_id = (select auth.uid())
    or reviewed_by = (select auth.uid())
    or _internal.is_platform_admin()
    or exists (
      select 1
      from public.nonprofit_admins na
      where na.nonprofit_id = onboarding_approval_receipts.nonprofit_id
        and na.user_id = (select auth.uid())
        and na.status = 'active'
    )
  );

revoke all on table public.onboarding_approval_receipts from public, anon, authenticated;
grant select on table public.onboarding_approval_receipts to authenticated;

create index onboarding_approval_receipts_subject_idx
  on public.onboarding_approval_receipts (subject_user_id, decided_at desc);
create index onboarding_approval_receipts_nonprofit_idx
  on public.onboarding_approval_receipts (nonprofit_id, decided_at desc);

create or replace function public.capture_onboarding_approval_receipt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_kind text;
  v_subject_user_id uuid;
  v_subject_email text;
  v_reviewer_id uuid;
  v_reviewer_name text;
begin
  if new.status not in ('approved', 'rejected') or new.status is not distinct from old.status then
    return new;
  end if;

  if tg_table_name = 'nonprofit_join_requests' then
    v_source_kind := 'join_request';
    v_subject_user_id := new.requester_id;
    v_subject_email := new.requester_email;
  elsif tg_table_name = 'nonprofit_claims' then
    v_source_kind := 'nonprofit_claim';
    v_subject_user_id := null;
    v_subject_email := new.claimant_email;
  else
    raise exception 'Unsupported onboarding approval source: %', tg_table_name;
  end if;

  if v_subject_user_id is null then
    select u.id
      into v_subject_user_id
      from auth.users u
     where lower(u.email) = lower(v_subject_email)
     order by u.created_at desc
     limit 1;
  end if;

  v_reviewer_id := coalesce(new.reviewed_by, auth.uid());

  if v_subject_user_id is null and v_reviewer_id is null then
    raise exception 'Cannot attribute onboarding approval receipt % % to a requester or reviewer',
      v_source_kind, new.id;
  end if;

  select nullif(trim(p.full_name), '')
    into v_reviewer_name
    from public.profiles p
   where p.id = v_reviewer_id;

  insert into public.onboarding_approval_receipts (
    source_kind,
    tenant_id,
    source_id,
    nonprofit_id,
    subject_user_id,
    decision,
    reviewed_by,
    reviewer_display_name,
    decided_at
  ) values (
    v_source_kind,
    coalesce(v_subject_user_id, v_reviewer_id),
    new.id,
    new.nonprofit_id,
    v_subject_user_id,
    new.status,
    v_reviewer_id,
    coalesce(v_reviewer_name, 'Organization administrator'),
    coalesce(new.reviewed_at, now())
  )
  on conflict (source_kind, source_id) do nothing;

  return new;
end;
$$;

revoke all on function public.capture_onboarding_approval_receipt() from public, anon, authenticated;
grant execute on function public.capture_onboarding_approval_receipt() to service_role;

create trigger capture_join_request_approval_receipt
after update of status on public.nonprofit_join_requests
for each row execute function public.capture_onboarding_approval_receipt();

create trigger capture_nonprofit_claim_approval_receipt
after update of status on public.nonprofit_claims
for each row execute function public.capture_onboarding_approval_receipt();

create or replace function public.delete_expired_onboarding_runs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.onboarding_runs
   where completed_at is not null
      or expires_at <= now();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.delete_expired_onboarding_runs() from public, anon, authenticated;
grant execute on function public.delete_expired_onboarding_runs() to service_role;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'delete-expired-onboarding-runs') then
    perform cron.schedule(
      'delete-expired-onboarding-runs',
      '17 3 * * *',
      'select public.delete_expired_onboarding_runs()'
    );
  end if;
end;
$$;
