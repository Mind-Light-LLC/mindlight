-- Close ordinary browser-role DML through the owner-rights public projection.
-- Catalog preflight 2026-09-30: anon and authenticated hold INSERT, UPDATE and
-- DELETE on this automatically updatable view. Its postgres owner bypasses RLS;
-- existing base-table triggers still apply. No production mutation was tested.
-- Evidence: .claude/plans/2026-09-30-vs01-public-write-revoke/schema-attestation.md.
--
-- Preserve SELECT, the view definition, service_role and postgres grants.
-- Invoker mode would break the read contract: the projection references base
-- columns anon cannot SELECT. The measured ACL has no PUBLIC grant or explicit
-- column ACL on this view. Effective privilege readback is required after apply.
--
-- This revokes the five named privileges. It retains PostgreSQL17 MAINTAIN;
-- anon/authenticated are therefore expected to retain SELECT + MAINTAIN, not
-- SELECT alone. It does not change creator-specific default privileges.
-- postgres defaults still grant authenticated DML, and supabase_admin defaults
-- grant browser roles DML. Future views require independent privilege checks.
-- No current row count, universal trigger bypass or exploitation is asserted.

revoke insert, update, delete, references, trigger
  on public.nonprofits_public
  from anon, authenticated;

-- Fail closed: if a grant survives (for example through PUBLIC), stop the
-- migration rather than record it as applied over a still-open door.
do $$
declare
  r text;
  v text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach v in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if has_table_privilege(r, 'public.nonprofits_public', v) then
        raise exception 'MAP-1: % still holds % on public.nonprofits_public', r, v;
      end if;
    end loop;
    if not has_table_privilege(r, 'public.nonprofits_public', 'SELECT') then
      raise exception 'MAP-1: % lost SELECT on public.nonprofits_public', r;
    end if;
  end loop;
end;
$$;

-- After separately approved application, read back effective table AND column
-- privileges for both browser roles, PUBLIC and inherited access paths. Expect
-- SELECT true; INSERT/UPDATE/DELETE/REFERENCES/TRIGGER false. Verify unchanged
-- view definition and service-role grants. Exercise public SELECT with a bounded
-- projection; do not use a production mutation to prove denial.
-- Migration presence in the ledger alone is not proof of effective revocation.
