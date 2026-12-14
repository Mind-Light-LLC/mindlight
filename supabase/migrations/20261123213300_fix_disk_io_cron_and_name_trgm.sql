-- Stop Disk IO budget depletion from cron.job_run_details sequential scans and
-- unindexed public.nonprofits.name ILIKE scans.
--
-- 1. Add a pg_trgm GIN index on public.nonprofits(name) so substring/ILIKE name
--    lookups do not full-scan the 745 MB public.nonprofits heap.
-- 2. Tighten public.prune_cron_job_run_details default retention from 7 days to
--    3 days and reschedule prune-cron-job-run-details from every 10 minutes
--    (144 unindexed heap scans/day = 3.39 TB disk reads) to once daily at 04:17 UTC.

create index if not exists idx_nonprofits_name_trgm
  on public.nonprofits using gin (name public.gin_trgm_ops);

create or replace function public.prune_cron_job_run_details(
  p_keep interval default interval '3 days'
)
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
  '17 4 * * *',
  $$select public.prune_cron_job_run_details('3 days');$$
);
