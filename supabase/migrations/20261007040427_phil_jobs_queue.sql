-- 20261007040427_phil_jobs_queue.sql
--
-- Allocated by: npm run migrations:new -- phil_jobs_queue
--
-- ============================================================================
-- phil_jobs becomes a real work queue: a server-only lane, a lease, retries
-- ============================================================================
-- WHY
--   No Phil work outlives the HTTP request that started it: no waitUntil, a
--   45 second budget, and the only runner phil_jobs ever had (phil-job-runner)
--   was deleted, so 30 of its 33 live rows ended failed or reaped. Long tasks,
--   standing tasks on a schedule (docs/product/task-rail/spec.md) and Phil
--   texting first all need one durable queue the phil-job-worker Edge function
--   drains.
--
-- REUSE, NOT A SECOND TABLE
--   public.phil_jobs already exists (baseline), is org scoped, is in the
--   supabase_realtime publication, and is read by the Tasks surface
--   (src/api/domains/intelligence/agentTaskFeed.ts). This migration extends it.
--   The existing status words are kept, because the Tasks ledger and the
--   reaper already speak them:
--     pending = queued, processing = running, completed = succeeded, failed,
--   and two are added: cancelled, awaiting_approval (output staged as a
--   phil_work_items row for a human).
--
-- THE LANE IS THE SECURITY BOUNDARY
--   Browser members may still INSERT (the legacy client path), so a client row
--   must never be claimed and run with service-role reach. Every row carries
--   lane 'client' or 'worker'. A BEFORE INSERT trigger forces lane 'client'
--   and clears the lease columns for every caller that is not service_role or
--   the owner, and only service_role can execute the claim function, which
--   reads lane 'worker' only. So a member can neither enqueue worker work nor
--   steer one.
--
-- RLS
--   SELECT: an ACTIVE seat (nonprofit_team.status or nonprofit_admins.status =
--   'active') or the org owner. The previous policy admitted pending team rows.
--   INSERT: same active-seat test plus user_id = auth.uid(); UPDATE and DELETE
--   have no policy and lose their grants. anon loses every grant.
--
-- SCHEDULE
--   pg_cron 'phil-job-worker' every minute posts to the worker with the Vault
--   service-role bearer, the exact pattern of 20260928002950 (connector-sync),
--   and only when a worker-lane row is due, so an idle queue costs no HTTP call.
--
-- SAFETY
--   Additive: new nullable or defaulted columns, a widened CHECK (every
--   existing value stays legal), new functions, one trigger, one cron job. Two
--   policies are recreated narrower (pending seats lose read and insert). The
--   reaper keeps its signature and now skips worker-lane rows, which have their
--   own lease expiry. No row is rewritten; every existing row defaults to lane
--   'client', so nothing already in the table becomes claimable.
-- ============================================================================

-- 1. Columns ------------------------------------------------------------------
alter table public.phil_jobs add column if not exists lane text not null default 'client';
alter table public.phil_jobs add column if not exists attempts integer not null default 0;
alter table public.phil_jobs add column if not exists max_attempts integer not null default 3;
alter table public.phil_jobs add column if not exists run_after timestamptz not null default now();
alter table public.phil_jobs add column if not exists locked_by text;
alter table public.phil_jobs add column if not exists locked_until timestamptz;
alter table public.phil_jobs add column if not exists progress jsonb not null default '{}'::jsonb;
alter table public.phil_jobs add column if not exists error text;
alter table public.phil_jobs add column if not exists idempotency_key text;
alter table public.phil_jobs add column if not exists started_at timestamptz;
alter table public.phil_jobs add column if not exists finished_at timestamptz;

comment on column public.phil_jobs.lane is
  'client = inserted by a browser member (never claimed by the worker); worker = enqueued by service_role and drained by phil-job-worker.';
comment on column public.phil_jobs.job_type is 'The job kind; phil-job-worker runs the handler registered under it.';
comment on column public.phil_jobs.user_id is 'Who the job runs for (created_by).';

alter table public.phil_jobs drop constraint if exists phil_jobs_status_check;
alter table public.phil_jobs add constraint phil_jobs_status_check check (
  status = any (array['pending', 'processing', 'completed', 'failed', 'cancelled', 'awaiting_approval'])
);
alter table public.phil_jobs drop constraint if exists phil_jobs_lane_check;
alter table public.phil_jobs add constraint phil_jobs_lane_check check (lane = any (array['client', 'worker']));
alter table public.phil_jobs drop constraint if exists phil_jobs_attempts_check;
alter table public.phil_jobs add constraint phil_jobs_attempts_check check (
  attempts >= 0 and max_attempts between 1 and 20
);

create index if not exists idx_phil_jobs_worker_due
  on public.phil_jobs (run_after, created_at)
  where lane = 'worker' and status in ('pending', 'processing');
create unique index if not exists uq_phil_jobs_idempotency
  on public.phil_jobs (nonprofit_id, job_type, idempotency_key)
  where idempotency_key is not null;

-- 2. Lane guard ---------------------------------------------------------------
-- SECURITY INVOKER on purpose: current_user must be the caller's role.
create or replace function public.phil_jobs_force_client_lane()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    new.lane := 'client';
    new.attempts := 0;
    new.locked_by := null;
    new.locked_until := null;
    new.idempotency_key := null;
  end if;
  return new;
end;
$$;
revoke all on function public.phil_jobs_force_client_lane() from public, anon, authenticated;

drop trigger if exists trigger_phil_jobs_force_client_lane on public.phil_jobs;
create trigger trigger_phil_jobs_force_client_lane
  before insert on public.phil_jobs
  for each row execute function public.phil_jobs_force_client_lane();

-- 3. Claim: SKIP LOCKED lease -------------------------------------------------
create or replace function public.phil_jobs_claim(
  p_worker text,
  p_kinds text[],
  p_limit integer default 5,
  p_lease_seconds integer default 120
)
returns setof public.phil_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 1), 1), 25);
  v_lease integer := least(greatest(coalesce(p_lease_seconds, 120), 10), 900);
begin
  if p_worker is null or length(trim(p_worker)) = 0 then
    raise exception 'phil_jobs_claim: worker id required';
  end if;

  -- A lease that expired on the final attempt ends the job; it is not retried.
  update public.phil_jobs
  set status = 'failed',
      error = coalesce(error, 'lease expired on the final attempt'),
      locked_by = null,
      locked_until = null,
      finished_at = now()
  where lane = 'worker'
    and status = 'processing'
    and locked_until < now()
    and attempts >= max_attempts;

  return query
  with due as (
    select j.id
    from public.phil_jobs j
    where j.lane = 'worker'
      and j.job_type = any (coalesce(p_kinds, array[]::text[]))
      and j.attempts < j.max_attempts
      and (
        (j.status = 'pending' and j.run_after <= now())
        or (j.status = 'processing' and j.locked_until < now())
      )
    order by j.run_after, j.created_at
    limit v_limit
    for update skip locked
  )
  update public.phil_jobs j
  set status = 'processing',
      attempts = j.attempts + 1,
      locked_by = p_worker,
      locked_until = now() + make_interval(secs => v_lease),
      started_at = coalesce(j.started_at, now())
  from due
  where j.id = due.id
  returning j.*;
end;
$$;

-- 4. Heartbeat: progress + lease extension, only while the lease is held ----
create or replace function public.phil_jobs_heartbeat(
  p_id uuid,
  p_worker text,
  p_progress jsonb,
  p_lease_seconds integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lease integer := least(greatest(coalesce(p_lease_seconds, 120), 10), 900);
begin
  update public.phil_jobs
  set progress = coalesce(p_progress, '{}'::jsonb),
      locked_until = now() + make_interval(secs => v_lease)
  where id = p_id and locked_by = p_worker and status = 'processing';
  return found;
end;
$$;

-- 5. Finish: one terminal or retry transition, only while the lease is held -
-- p_outcome: succeeded | awaiting_approval | failed. A failed outcome with a
-- retry delay and attempts left returns the job to pending at now()+delay.
create or replace function public.phil_jobs_finish(
  p_id uuid,
  p_worker text,
  p_outcome text,
  p_result jsonb default null,
  p_error text default null,
  p_retry_after_seconds integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_outcome not in ('succeeded', 'awaiting_approval', 'failed') then
    raise exception 'phil_jobs_finish: unknown outcome %', p_outcome;
  end if;

  update public.phil_jobs j
  set status = case
        when p_outcome = 'succeeded' then 'completed'
        when p_outcome = 'awaiting_approval' then 'awaiting_approval'
        when p_retry_after_seconds is not null and j.attempts < j.max_attempts then 'pending'
        else 'failed'
      end,
      result = coalesce(p_result, j.result),
      error = case when p_outcome = 'failed' then left(coalesce(p_error, 'failed'), 2000) else null end,
      run_after = case
        when p_outcome = 'failed' and p_retry_after_seconds is not null and j.attempts < j.max_attempts
          then now() + make_interval(secs => least(greatest(p_retry_after_seconds, 1), 86400))
        else j.run_after
      end,
      finished_at = case
        when p_outcome = 'failed' and p_retry_after_seconds is not null and j.attempts < j.max_attempts
          then null
        else now()
      end,
      locked_by = null,
      locked_until = null
  where j.id = p_id and j.locked_by = p_worker and j.status = 'processing'
  returning j.status into v_status;

  return v_status;
end;
$$;

revoke all on function public.phil_jobs_claim(text, text[], integer, integer) from public, anon, authenticated;
revoke all on function public.phil_jobs_heartbeat(uuid, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.phil_jobs_finish(uuid, text, text, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.phil_jobs_claim(text, text[], integer, integer) to service_role;
grant execute on function public.phil_jobs_heartbeat(uuid, text, jsonb, integer) to service_role;
grant execute on function public.phil_jobs_finish(uuid, text, text, jsonb, text, integer) to service_role;

-- 6. Reaper skips the worker lane (same signature, same grants) -------------
create or replace function public.phil_jobs_reap_abandoned(threshold_hours integer default 24)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reaped integer;
begin
  update public.phil_jobs
  set
    status = 'failed',
    result = case when jsonb_typeof(result) = 'object' then result else '{}'::jsonb end
      || jsonb_build_object(
           'error', format('abandoned: no worker heartbeat within %s hours', threshold_hours),
           'reaped_at', timezone('utc', now()),
           'reaped_from_status', status
         )
  where lane = 'client'
    and status in ('pending', 'processing')
    and updated_at < timezone('utc', now()) - make_interval(hours => threshold_hours);

  get diagnostics reaped = row_count;
  return reaped;
end;
$$;
revoke all on function public.phil_jobs_reap_abandoned(integer) from public, anon, authenticated;
grant execute on function public.phil_jobs_reap_abandoned(integer) to service_role;

-- 7. RLS: active seats only ---------------------------------------------------
alter table public.phil_jobs enable row level security;

drop policy if exists "Phil jobs readable by nonprofit team" on public.phil_jobs;
create policy "Phil jobs readable by nonprofit team" on public.phil_jobs
  for select to authenticated
  using (
    nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = (select auth.uid()) and nt.status = 'active'
    )
    or nonprofit_id in (
      select na.nonprofit_id from public.nonprofit_admins na
      where na.user_id = (select auth.uid()) and na.status = 'active'
    )
    or nonprofit_id in (
      select n.id from public.nonprofits n where n.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Phil jobs insert by nonprofit team" on public.phil_jobs;
create policy "Phil jobs insert by nonprofit team" on public.phil_jobs
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and lane = 'client'
    and (
      nonprofit_id in (
        select nt.nonprofit_id from public.nonprofit_team nt
        where nt.profile_id = (select auth.uid()) and nt.status = 'active'
      )
      or nonprofit_id in (
        select na.nonprofit_id from public.nonprofit_admins na
        where na.user_id = (select auth.uid()) and na.status = 'active'
      )
      or nonprofit_id in (
        select n.id from public.nonprofits n where n.owner_id = (select auth.uid())
      )
    )
  );

-- Born-open defaults: revoke every verb, grant back the two the policies govern.
revoke all on table public.phil_jobs from public, anon, authenticated;
grant select, insert on table public.phil_jobs to authenticated;

comment on table public.phil_jobs is
  'Phil job queue. lane worker: enqueued by service_role, claimed by phil-job-worker via phil_jobs_claim (SKIP LOCKED lease), finished via phil_jobs_finish. lane client: legacy browser inserts, never claimed, reaped after 24h by phil_jobs_reap_abandoned.';

-- 8. Schedule -----------------------------------------------------------------
do $phil_job_worker_cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron not installed - skipping phil-job-worker cron setup.';
    return;
  end if;

  perform cron.schedule(
    'phil-job-worker',
    '* * * * *',
    $job$
    with s as (
      select
        (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
        (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
    )
    select net.http_post(
      url := s.url || '/functions/v1/phil-job-worker',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"limit": 5}'::jsonb,
      timeout_milliseconds := 60000
    ) from s
    where s.url is not null and s.key is not null
      and exists (
        select 1 from public.phil_jobs j
        where j.lane = 'worker'
          and ((j.status = 'pending' and j.run_after <= now())
            or (j.status = 'processing' and j.locked_until < now()))
      );
    $job$
  );
end;
$phil_job_worker_cron$;
