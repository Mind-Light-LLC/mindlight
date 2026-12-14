-- Revoke EXECUTE from the browser roles on the four EARLIER audit outbox
-- functions, closing the same latent grant that 20260817060950 and
-- 20260817062846 were amended to close for the six new ones.
--
-- HOW THESE WERE FOUND, and why the count is four rather than three.
--
-- While verifying the five new outbox functions after applying them to prod on
-- 2026-08-17, the same introspection listed their older siblings as still
-- carrying `anon_exec=true`. Enumerating properly rather than reading the first
-- screen turned up a fourth, outbox_on_work_item_executed, which had not
-- appeared in the partial listing. Introspected, not remembered:
--
--   select p.proname
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'audit' and p.prosecdef
--     and (has_function_privilege('anon', p.oid, 'EXECUTE')
--       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
--
-- WHY THIS IS NOT AN INCIDENT, stated so nobody re-escalates it later.
--
-- These are not reachable today, for two independent reasons, both verified on
-- prod 2026-08-17:
--   1. Neither anon nor authenticated holds USAGE on the `audit` schema
--      (has_schema_privilege returns false for both), so the PUBLIC grant
--      resolves to nothing.
--   2. SEC-02 scopes to schema `public`, so these were never counted and the
--      posture ratchet was never wrong.
-- They are also trigger functions returning `trigger`, which Postgres refuses
-- to invoke directly.
--
-- WHY REVOKE ANYWAY.
--
-- Reason 1 is a property of a DIFFERENT object. The safety of these four rests
-- entirely on one schema-level grant that no detector watches, and a single
-- future `grant usage on schema audit` made for an unrelated reason would
-- expose all four at once with nothing reporting it. That is precisely the
-- composition failure `.claude/rules/security-truth.md` exists to name: each
-- layer assessed as safe because the other one holds.
--
-- Reasons 2 and 3 are properties of the current tooling and the current
-- Postgres, not of this system's intent.
--
-- The durable fix is the default privilege itself, and it is NOT available to
-- us: the defacl belongs to supabase_admin, and migrations run as `postgres`,
-- which cannot alter another role's defaults (confirmed 2026-08-16 in a
-- rolled-back transaction, per 20260817031650). Until a human changes that
-- through Supabase, every new function is born granted to PUBLIC and each
-- migration must revoke its own.
--
-- Triggers are unaffected: a trigger executes its function as the table owner,
-- never as the session role, so no EXECUTE grant is consulted.
--
-- REVERSAL: grant execute on function audit.<name>() to public;
-- Nothing in the product would need that.

-- NO explicit begin/commit here. The runner wraps each file in its own
-- transaction, and a file issuing its own `commit;` ends that wrapper, which is
-- how statements escaped a dry run on 2026-08-15.

revoke all on function audit.outbox_on_claim_approved() from public, anon, authenticated;
revoke all on function audit.outbox_on_donation_insert() from public, anon, authenticated;
revoke all on function audit.outbox_on_donation_status() from public, anon, authenticated;
revoke all on function audit.outbox_on_work_item_executed() from public, anon, authenticated;

-- Prove it inside the same transaction, across the WHOLE schema rather than the
-- four names above. Written this way on purpose: if a fifth legacy function
-- exists that this file's author did not enumerate, or one is added later in
-- the same batch, the migration fails here instead of reporting success while
-- leaving it granted. That is the failure mode that produced this file.
do $$
declare
  leftover text;
begin
  select string_agg(p.proname, ', ' order by p.proname) into leftover
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'audit'
    and p.prosecdef
    and (has_function_privilege('anon', p.oid, 'EXECUTE')
      or has_function_privilege('authenticated', p.oid, 'EXECUTE'));

  if leftover is not null then
    raise exception
      'audit definer function(s) still executable by a browser role: %', leftover;
  end if;
end $$;
