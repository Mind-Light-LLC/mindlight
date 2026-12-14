-- Disk IO. cron.job_run_details was a 599 MB heap, sequential-scanned, never
-- vacuumed. Delete runs older than 7 days in batches of 5000. VACUUM cannot
-- run inside a migration transaction; autovacuum reclaims the freed pages.
-- The function is security definer so the cron job can delete, and it is
-- revoked from anon, authenticated, and PUBLIC.

create or replace function public.prune_cron_job_run_details(p_keep interval default interval '7 days')
returns integer
language plpgsql
security definer
set search_path = pg_catalog, cron
as $$
declare
  removed integer;
begin
  delete from cron.job_run_details
  where ctid in (
    select ctid
    from cron.job_run_details
    where end_time is not null
      and end_time < now() - p_keep
    limit 5000
  );
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.prune_cron_job_run_details(interval) from public, anon, authenticated;
grant execute on function public.prune_cron_job_run_details(interval) to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune-cron-job-run-details') then
    perform cron.unschedule('prune-cron-job-run-details');
  end if;
end
$$;

select cron.schedule(
  'prune-cron-job-run-details',
  '*/10 * * * *',
  $$select public.prune_cron_job_run_details('7 days');$$
);
