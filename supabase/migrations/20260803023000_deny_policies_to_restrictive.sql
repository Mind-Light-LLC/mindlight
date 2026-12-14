-- 20260803023000_deny_policies_to_restrictive.sql
--
-- Fixes the deny-as-PERMISSIVE bug found by the 2026-07-31 security survey and
-- re-verified against live on 2026-08-02. A PERMISSIVE policy with USING (false)
-- denies nothing: permissive policies are OR-combined, so it contributes
-- "OR false", which is the identity. Every policy touched here was introspected
-- on live prod on 2026-08-02 (evidence:
-- .claude/plans/2026-08-02-deny-restrictive/schema-attestation.md).
--
-- Two different fixes, because the four affected tables carry two different
-- intents:
--
-- community_participation, community_votes ("deny direct public modifications"):
--   Intent is public read, no direct browser writes. Today that holds only
--   because NO permissive write policy evaluates true; the three per-verb
--   "Deny direct public modifications ..." policies are no-ops. They are
--   converted to AS RESTRICTIVE with the same names, which makes the denial
--   structural: even if a permissive write policy is added by accident later,
--   browser writes stay blocked until the restrictive policy is deliberately
--   removed. The FOR ALL "*_dormant_deny_all" policies cannot be converted the
--   same way (a restrictive FOR ALL false would also deny the public SELECT
--   that is live today), and as permissive they are pure no-ops, so they are
--   dropped.
--
-- plaid_accounts, plaid_connections:
--   These have live, legitimate capability-gated access:
--   user_has_capability(nonprofit_id, ...) policies used by the finance and
--   settings workspaces (src/api/domains/financials.ts, integrations.ts), and
--   user_has_capability was verified by object on live: SECURITY DEFINER with
--   pinned search_path, authorizing via profiles.role and active
--   nonprofit_team membership. Converting deny_all to RESTRICTIVE here would
--   AND false into every check and lock those workspaces out. The correct fix
--   is to drop the no-op deny_all policies. Effective access is unchanged:
--   capability-gated for browser roles, full for service_role.
--
-- Net effective-access change of this migration: NONE, for every role and every
-- verb on all four tables. Verified behaviorally in a rolled-back dry run
-- against prod (anon row visibility identical before and after; anon INSERT
-- blocked with SQLSTATE 42501 after). What changes is the enforcement
-- structure (restrictive instead of accidental) and the advisor noise
-- (96 multiple_permissive_policies findings from these tables go to 0).

do $$
declare
  t record;
  pol_name text;
begin
  for t in
    select * from (values
      ('community_participation', 'participation'),
      ('community_votes', 'votes')
    ) as v(tab, noun)
  loop
    -- INSERT deny: recreate as restrictive under the same name
    pol_name := format('Deny direct public modifications to %s insert', t.noun);
    if exists (select 1 from pg_policies
               where schemaname = 'public' and tablename = t.tab
                 and policyname = pol_name and permissive = 'PERMISSIVE') then
      execute format('drop policy %I on public.%I', pol_name, t.tab);
    end if;
    if not exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = t.tab
                     and policyname = pol_name) then
      execute format(
        'create policy %I on public.%I as restrictive for insert to public with check (false)',
        pol_name, t.tab);
    end if;

    -- UPDATE deny
    pol_name := format('Deny direct public modifications to %s update', t.noun);
    if exists (select 1 from pg_policies
               where schemaname = 'public' and tablename = t.tab
                 and policyname = pol_name and permissive = 'PERMISSIVE') then
      execute format('drop policy %I on public.%I', pol_name, t.tab);
    end if;
    if not exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = t.tab
                     and policyname = pol_name) then
      execute format(
        'create policy %I on public.%I as restrictive for update to public using (false)',
        pol_name, t.tab);
    end if;

    -- DELETE deny
    pol_name := format('Deny direct public modifications to %s delete', t.noun);
    if exists (select 1 from pg_policies
               where schemaname = 'public' and tablename = t.tab
                 and policyname = pol_name and permissive = 'PERMISSIVE') then
      execute format('drop policy %I on public.%I', pol_name, t.tab);
    end if;
    if not exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = t.tab
                     and policyname = pol_name) then
      execute format(
        'create policy %I on public.%I as restrictive for delete to public using (false)',
        pol_name, t.tab);
    end if;

    -- FOR ALL dormant deny: permissive no-op, unconvertible without killing the
    -- live public SELECT, dropped
    execute format('drop policy if exists %I on public.%I',
                   t.tab || '_dormant_deny_all', t.tab);
  end loop;
end $$;

-- Plaid: the deny_all policies deny nothing as permissive and would break the
-- capability-gated finance and settings workspaces as restrictive. Dropped.
drop policy if exists "plaid_accounts_deny_all" on public."plaid_accounts";
drop policy if exists "plaid_connections_deny_all" on public."plaid_connections";
