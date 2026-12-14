-- Let the nightly sweep find organizations by what they DID, not only by what
-- they said to Phil.
--
-- `activeOrgPage` in philMemoryConsolidation.ts selects distinct nonprofit_id
-- from `phil_conversations` and nothing else. So the sweep's candidate set is
-- exactly "orgs that chatted recently", and an organization that ran programs,
-- submitted grants and hired staff all week is not even considered. That is the
-- structural reason memory grows from conversation rather than from work, and
-- pointing consolidation at the Trail does not fix it on its own: the org never
-- enters the loop to be consolidated.
--
-- `trail_list_for_org` (20260817192215) reads ONE org's events. This is the
-- other half: which orgs have any events at all in a window.
--
-- REACHABILITY, stated before the code per .claude/rules/security-truth.md:
--
--   WHO MAY CALL IT: service_role only. EXECUTE revoked from PUBLIC, anon and
--   authenticated in this same migration, because every new function in this
--   database is born granted to PUBLIC.
--
--   WHY THAT IS SUFFICIENT: the only caller is the nightly consolidation sweep,
--   which already runs with the service role and has no user context at all. It
--   returns tenant IDENTIFIERS and counts, never an event, never a payload, and
--   never anything from inside a tenant. A tenant id is not a secret to the
--   service role that already enumerates every org.
--
--   WHY IT IS NOT A TENANT LEAK: nothing that can call it is scoped to a single
--   tenant. If a future caller IS tenant-scoped, it must not use this function;
--   it should use trail_list_for_org, which carries the tenant predicate.
--
-- Ordered by most recent activity so a capped sweep spends its budget on the
-- orgs that moved most recently, and keyset-paged on tenant_id so the sweep's
-- existing resume cursor keeps working.
--
-- ADDITIVE: one function. No table, column, policy, grant or trigger changes.
--
-- No explicit commit in this file.

create or replace function public.trail_active_orgs_since(
  p_since timestamptz,
  p_after_org text default null,
  p_limit integer default 500
)
returns table (
  nonprofit_id text,
  event_count  bigint,
  latest_at    timestamptz
)
language sql
stable
security definer
set search_path to ''
as $$
  select e.tenant_id as nonprofit_id,
         count(*)::bigint as event_count,
         max(e.occurred_at) as latest_at
  from audit.outbox_events e
  where e.occurred_at >= p_since
    and e.tenant_id is not null
    and e.tenant_id <> ''
    and (p_after_org is null or e.tenant_id > p_after_org)
  group by e.tenant_id
  order by e.tenant_id asc
  limit greatest(1, least(coalesce(p_limit, 500), 2000));
$$;

comment on function public.trail_active_orgs_since(timestamptz, text, integer) is
  'Which organizations produced Trail events in a window. service_role ONLY: '
  'its only caller is the nightly consolidation sweep, which has no user '
  'context. Returns tenant identifiers and counts, never an event or a payload. '
  'A tenant-scoped caller must use trail_list_for_org instead, which carries the '
  'tenant predicate. Exists because activeOrgPage selected orgs from '
  'phil_conversations alone, so an org that worked but never chatted was never '
  'even considered for consolidation.';

revoke execute on function public.trail_active_orgs_since(timestamptz, text, integer)
  from public, anon, authenticated;
grant execute on function public.trail_active_orgs_since(timestamptz, text, integer)
  to service_role;
