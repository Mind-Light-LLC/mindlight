-- 20261110080044_people_active_now_count.sql
--
-- Allocated by: npm run migrations:new -- people_active_now_count
--
-- People active now: for one organization, the number of distinct people with
-- an active enrollment right now, in total and per program, in one call.
--
-- Why this exists
--   The Programs card "People enrolled" counts people with an active enrollment
--   right now (Dishant, 2026-11-09). The only server count of people,
--   public.people_served_count(), counts people served over a window (the
--   trailing 30 days by default). Anything else would be counted in the browser
--   from capped rows that carry names.
--
-- Security model, copied from public.people_served_count() as it is live on
-- 2026-11-10 (schema attestation, 2026-11-10-card-grid-db-reads)
--   plpgsql, STABLE, SECURITY DEFINER, search_path pinned empty, every reference
--   schema qualified. The first statement checks membership and raises
--   insufficient_privilege for anyone who is neither a member nor a platform
--   admin. EXECUTE is revoked from public and anon and granted to authenticated
--   and service_role. Only counts leave the function, never a row or a name.
--   Restricted people are counted, as the spine decided on 2026-09-05: a number
--   is not a disclosure.
--
-- What counts
--   An enrollment with status 'active', not soft deleted, that started on or
--   before today (the server date people_served_count ends its window on),
--   whose person is not soft deleted. Referred, waitlisted, paused and exited
--   enrollments do not count. A person active in two programs counts once in the
--   total and once in each program.
--
-- Shape
--   One row with program_id null: the total across every program. Then one row
--   per program with at least one active person. An organization with none gets
--   the total row alone, with 0.
--
-- Additive only: one new function. Nothing is dropped or rewritten.

create or replace function public.people_active_now_count(p_nonprofit_id text)
returns table (program_id uuid, active_people bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (_internal.is_member_of_tenant(p_nonprofit_id) or _internal.is_platform_admin()) then
    raise insufficient_privilege using message = 'people_active_now_count: not a member of this organization';
  end if;

  return query
  select e.program_id, count(distinct e.person_id)
  from public.program_enrollments e
  where e.nonprofit_id = p_nonprofit_id
    and e.deleted_at is null
    and e.status = 'active'
    and e.enrolled_at <= current_date
    and exists (
      select 1
      from public.people p
      where p.id = e.person_id
        and p.deleted_at is null
    )
  group by grouping sets ((), (e.program_id))
  order by e.program_id nulls first;
end;
$$;
revoke all on function public.people_active_now_count(text) from public;
revoke all on function public.people_active_now_count(text) from anon;
grant execute on function public.people_active_now_count(text) to authenticated;
grant execute on function public.people_active_now_count(text) to service_role;
comment on function public.people_active_now_count(text) is
  'Distinct people with an active enrollment right now for an org: one row with program_id null for the total, then one row per program with any. Membership checked first; raises for a non-member. Counts only, never rows, so restricted people are counted without being disclosed.';
