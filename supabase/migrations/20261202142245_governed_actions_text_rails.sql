-- 20261202142245_governed_actions_text_rails.sql
--
-- Allocated by: npm run migrations:new -- governed_actions_text_rails
--
-- ============================================================================
-- governed_actions: admit the text rails Phil sends on (twilio_sms, photon_imessage)
-- ============================================================================
-- RED TIER. A constraint change on the governance record. It needs Dishant's
-- review before /land applies it to production.
--
-- WHY
--   Phil's one send path (release 4136b5d8d, PR #1152) records every message
--   Phil sends to a person as a public.governed_actions row (verb
--   phil.send_to_user) before it goes out: no row, no send. Its row builder
--   (supabase/functions/_shared/philV3/sendToUser/outbox.ts, railFor) sets
--   execution_rail to twilio_sms for SMS and WhatsApp and photon_imessage for
--   iMessage. The live governed_actions_execution_rail_check (read on
--   production 2026-12-02) admits only internal_db, stripe_connect,
--   quickbooks_online, resend_email and blackbaud, so every text notice would
--   fail its insert and, because a proactive send refuses to go out without its
--   row, never send. That is why PHIL_SEND_OUTBOX stays off until this file
--   reads APPLIED on production.
--
-- WHAT
--   1. governed_actions_execution_rail_check is dropped and re-added in one
--      ALTER with the five live values plus twilio_sms and photon_imessage.
--      Nothing is removed, so every existing row still passes (production held
--      one row, rail internal_db, on 2026-12-02). The re-add validates the
--      table under a brief ACCESS EXCLUSIVE lock; the table is tiny.
--   2. _internal.governed_actions_execution_rails() returns the same list. It is
--      the object release:brief and /land look up to read this file APPLIED
--      (a constraint alone parses as UNKNOWN and the land refuses it), and it
--      is a readable copy of the allowlist for tests. The constraint stays a
--      literal list on purpose: a CHECK that called a function would not
--      re-check old rows if the function were later replaced.
--   3. A post-condition raises, so the applier rolls back, unless the
--      constraint admits exactly the seven rails the function returns.
--
--   Not changed: the lifecycle guard, the grants, the one SELECT policy, the
--   status, tier and principal checks. Phil's rows already pass all of them
--   (principal internal_agent, tier autonomous_green, born approved or
--   policy_blocked, settled approved -> executed, failed or cancelled).
--
-- ROLLBACK (only while no row carries a new rail; the re-add refuses otherwise,
-- which is the guard working). Turn PHIL_SEND_OUTBOX off first.
--   alter table public.governed_actions
--     drop constraint if exists governed_actions_execution_rail_check,
--     add constraint governed_actions_execution_rail_check check (execution_rail in (
--       'internal_db', 'stripe_connect', 'quickbooks_online', 'resend_email', 'blackbaud'));
--   drop function if exists _internal.governed_actions_execution_rails();
--
-- No own BEGIN or COMMIT: the applier wraps the file and its ledger row in one
-- transaction. Proven on an isolated PostgreSQL by
-- supabase/tests/governedActionsTextRails.test.sql.
--
-- No em dashes.

alter table public.governed_actions
  drop constraint if exists governed_actions_execution_rail_check,
  add constraint governed_actions_execution_rail_check check (execution_rail in (
    'internal_db', 'stripe_connect', 'quickbooks_online', 'resend_email', 'blackbaud',
    'twilio_sms', 'photon_imessage'
  ));

create or replace function _internal.governed_actions_execution_rails()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'internal_db', 'stripe_connect', 'quickbooks_online', 'resend_email', 'blackbaud',
    'twilio_sms', 'photon_imessage'
  ]::text[];
$$;

comment on function _internal.governed_actions_execution_rails() is
  'The execution rails governed_actions_execution_rail_check admits; twilio_sms and photon_imessage added for Phil text sends. Keep in step with the constraint.';

revoke all on function _internal.governed_actions_execution_rails() from public, anon, authenticated, service_role;

do $$
declare
  v_def text;
  v_rail text;
begin
  select pg_get_constraintdef(oid)
    into v_def
    from pg_constraint
   where conrelid = 'public.governed_actions'::regclass
     and conname = 'governed_actions_execution_rail_check';
  if v_def is null then
    raise exception 'governed_actions rails: governed_actions_execution_rail_check is missing';
  end if;
  foreach v_rail in array _internal.governed_actions_execution_rails() loop
    if position(quote_literal(v_rail) in v_def) = 0 then
      raise exception 'governed_actions rails: % is not admitted by %', v_rail, v_def;
    end if;
  end loop;
  if (select count(*) from regexp_matches(v_def, '''[a-z_]+''::text', 'g'))
     <> cardinality(_internal.governed_actions_execution_rails()) then
    raise exception 'governed_actions rails: constraint and function disagree: %', v_def;
  end if;
end;
$$;

