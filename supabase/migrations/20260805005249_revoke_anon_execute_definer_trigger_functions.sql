-- 20260805005249_revoke_anon_execute_definer_trigger_functions.sql
--
-- Revoke anon and authenticated EXECUTE on SECURITY DEFINER trigger functions.
--
-- SCOPE. The eight functions below are every `public` SECURITY DEFINER function
-- that returns `trigger` and that `anon` can still execute on prod as of
-- 2026-08-04. They are SEC-02 findings by the letter of the detector: definer,
-- anon-executable, no authorization helper in the body.
--
-- WHY THEY ARE NOT HOLES, PROVEN RATHER THAN ASSERTED. Every one has
-- `prorettype = 'trigger'::regtype`, verified live. PostgREST does not publish a
-- function returning `trigger`, and Postgres itself refuses direct invocation
-- with "trigger functions can only be called as triggers" (errcode 0A000) before
-- a single statement of the body runs. There is no request that reaches them.
--
-- WHY REVOKE ANYWAY. The grant is surface with no consumer. Removing it is
-- cheaper and more honest than spending eight named exemptions with expiry dates
-- on functions nobody can call, and it means the detector stops counting them
-- because the reachability really went away rather than because a list absorbed
-- them.
--
-- PROOF THAT A REVOKED TRIGGER FUNCTION STILL FIRES. Firing a trigger does not
-- check EXECUTE on the trigger function against the invoking role; the privilege
-- checked is on the table. This is not taken on faith. Twenty SECURITY DEFINER
-- trigger functions in this same database already have EXECUTE revoked from
-- `anon` and back enabled triggers today. The decisive one is
-- `public.tg_bound_anon_insert`: prosecdef = true, anon EXECUTE = false, and it
-- is enabled (tgenabled = 'O') on seven tables where anon DOES hold INSERT,
-- including contact_submissions, waitlist_signups, onboarding_leads and
-- form_responses. If firing required EXECUTE, every anonymous contact form
-- submission on the live site would already be failing. They are not.
--
-- BOTH GRANT PATHS, WHICH IS THE PART THAT WAS MISSED BEFORE.
-- `20260527140000_revoke_anon_security_definer.sql` revoked FROM PUBLIC and left
-- the explicit per-role grants. `20260725000000_revoke_definer_rpc_surface.sql`
-- revokes FROM anon, authenticated and leaves the PUBLIC grant. A privilege held
-- through PUBLIC is not removed by revoking it from anon, so on prod today
-- `has_function_privilege('anon', ...)` is still true for several of the
-- functions that second migration names. Live ACLs read on 2026-08-04 show five
-- of the eight below holding EXECUTE only through PUBLIC and three holding it
-- through PUBLIC plus an explicit anon grant. This migration names PUBLIC, anon
-- and authenticated together so neither path survives.
--
-- Idempotent, and tolerant of a function that prod does not have: REVOKE of a
-- privilege that is not held is a no-op, and the regprocedure guard skips a
-- signature that does not resolve rather than aborting the migration.

do $$
declare
  sig text;
  sigs constant text[] := array[
    'public._guard_chart_of_accounts_provider_columns()',
    'public._preserve_confirmed_classification()',
    'public.enqueue_phil_knowledge_index()',
    'public.enqueue_phil_knowledge_index_workspace_file()',
    'public.expire_stale_pending_invitations()',
    'public.force_untrusted_grants_undiscoverable()',
    'public.guard_closed_period_lines()',
    'public.public_map_items_after_location_row()'
  ];
begin
  foreach sig in array sigs loop
    if to_regprocedure(sig) is null then
      raise notice 'skipped (absent on this database): %', sig;
      continue;
    end if;

    -- Guard the class rather than the list. If one of these ever stops being a
    -- trigger function, the unreachability argument above stops holding and this
    -- migration must not quietly revoke a live RPC on the strength of it.
    if (select p.prorettype from pg_proc p where p.oid = to_regprocedure(sig)) <> 'trigger'::regtype then
      raise exception
        'refusing to revoke %: it no longer returns trigger, so the unreachability argument in this migration no longer applies', sig;
    end if;

    execute format('revoke execute on function %s from public, anon, authenticated', sig);
  end loop;
end $$;
