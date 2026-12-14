-- 20261123022024_fund_class_balances_invoker_revoke_anon.sql
--
-- Allocated by: npm run migrations:new -- fund_class_balances_invoker_revoke_anon
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-absorb-db-anon-locks/schema-attestation.md
--   .claude/plans/2026-11-22-absorb-db-anon-locks/security-attestation.md
--
-- Close the anon read of public.v_fund_class_balances.
--
-- WHAT IS WRONG. The view sums public.financial_transactions by nonprofit_id
-- and fund class, with no WHERE of its own. A view runs as its owner unless
-- security_invoker is on. The owner is postgres, and postgres bypasses RLS.
-- anon holds SELECT (measured 2026-11-19 and re-verified live 2026-11-22), so
-- the public anon key can read every org's totals wherever invoker is off.
--
-- WHY THE TWO DATABASES DIFFER. Read-only, by object:
--
--   staging uwsgewhjjedsrkgtllml (created 2026-08-20, no supabase_migrations
--   schema at all):
--     reloptions = null                         -- invoker off
--     relacl     anon = arwdDxtm                -- born-open ALL, including SELECT
--     anon EXECUTE on user_has_capability = true
--     financial_transactions count = 0          -- empty at probe time, grant is not
--
--   prod zdcbqrqriawuutsbambd (re-verified live 2026-11-22):
--     reloptions = {security_invoker=on}        -- hand ALTER, see below
--     relacl     anon holds SELECT = true       -- table and all 5 column grants
--     anon EXECUTE on user_has_capability = false
--     schema_migrations has 20260805032700 (the CREATE) and versions through
--     2026-11-22, and does NOT have 20260823000024 or 20260825221929.
--
-- 20260805032700 created the view with no security_invoker. Its comment said
-- that meant the caller's RLS applied. That is the inverted Postgres 15
-- default: invoker is off unless set, and the view then bypasses RLS.
-- Supabase default privileges granted anon at create time. The CREATE only
-- named authenticated and service_role; the anon grant is the default ACL,
-- not a line in that file.
--
-- 20260823000024 (set security_invoker) and 20260825221929 (grant
-- authenticated only, on purpose not anon) were written after prod had
-- already moved on. They are not in prod's ledger, so a normal migration
-- apply will not go back and run them. Prod's invoker flag is the hand ALTER
-- those files describe. Staging was created three days before the repair
-- file and has no migration ledger, so it still has the original view.
-- This file is a new, later version. It is the one both databases will run.
--
-- WHAT THIS DOES.
--   1. security_invoker = on, so the caller's RLS on financial_transactions
--      applies. The live SELECT policy on both databases is
--      "Financials are viewable by users with capability", TO public,
--      USING user_has_capability(nonprofit_id, 'feature:financial_command_center').
--      That function is SECURITY DEFINER and returns false when auth.uid()
--      is null or the caller has no active team row with the capability or
--      a founder / executive_director / owner / admin role.
--   2. REVOKE ALL from anon and PUBLIC, including column grants. anon is not
--      a caller of this view. The Finance tab reads it through the browser
--      client as the signed-in user (authenticated). org-data-export reads
--      it with the service role after an org-admin check. Nothing asks anon
--      to see restriction-class totals.
--   3. GRANT SELECT to authenticated and service_role, so a database whose
--      hand fix stripped those grants still serves the tab and the export.
--      Both roles already hold SELECT on the base table. service_role
--      bypasses RLS. authenticated does not, and keeps exactly the rows the
--      ledger policy already allows.
--
-- Invoker alone would already hide rows from anon, because the function
-- returns false for a null uid. The revoke is still required. On staging
-- anon could execute the function, so a later policy change would reopen the
-- view to the anon key. On prod anon cannot execute it, so the view errors
-- instead of returning rows, which is one GRANT EXECUTE away from that same
-- dependency. Removing the grant fails closed at the view.
--
-- Not changed: the view body, the ledger policies, authenticated's other
-- grants, service_role's other grants, ci_gate's SELECT on prod. The view
-- is a GROUP BY aggregate, so it is not auto-updatable. No table is created.
--
-- Idempotent and transactional. No em dashes.

begin;

alter view public.v_fund_class_balances set (security_invoker = on);

revoke all privileges on table public.v_fund_class_balances from anon, public;
-- Column grants live in pg_attribute.attacl, apart from the table ACL.
-- Each privilege names the columns. A bare ALL on a column list is avoided
-- because MAINTAIN is table-level and is not a column privilege.
revoke select (
  nonprofit_id, fund_class, total_amount, transaction_count, last_transaction_at
), insert (
  nonprofit_id, fund_class, total_amount, transaction_count, last_transaction_at
), update (
  nonprofit_id, fund_class, total_amount, transaction_count, last_transaction_at
), references (
  nonprofit_id, fund_class, total_amount, transaction_count, last_transaction_at
) on table public.v_fund_class_balances from anon, public;

grant select on table public.v_fund_class_balances to authenticated;
grant select on table public.v_fund_class_balances to service_role;

do $$
declare
  opts text[];
  col text;
begin
  select c.reloptions into opts
  from pg_catalog.pg_class c
  where c.oid = 'public.v_fund_class_balances'::regclass;

  if not (
    'security_invoker=on' = any (opts)
    or 'security_invoker=true' = any (opts)
  ) then
    raise exception
      'v_fund_class_balances security_invoker did not stick (reloptions=%)',
      opts;
  end if;

  if has_table_privilege('anon', 'public.v_fund_class_balances', 'SELECT') then
    raise exception 'anon still holds SELECT on v_fund_class_balances';
  end if;

  foreach col in array array[
    'nonprofit_id',
    'fund_class',
    'total_amount',
    'transaction_count',
    'last_transaction_at'
  ]
  loop
    if has_column_privilege('anon', 'public.v_fund_class_balances', col, 'SELECT') then
      raise exception 'anon still holds SELECT on v_fund_class_balances.%', col;
    end if;
  end loop;

  if not has_table_privilege('authenticated', 'public.v_fund_class_balances', 'SELECT') then
    raise exception 'authenticated lost SELECT on v_fund_class_balances';
  end if;

  if not has_table_privilege('service_role', 'public.v_fund_class_balances', 'SELECT') then
    raise exception 'service_role lost SELECT on v_fund_class_balances';
  end if;
end $$;

commit;
