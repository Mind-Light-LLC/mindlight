-- 20260701080605_fix_prevent_mass_delete_count_deleted_rows.sql
-- AVAILABILITY FIX: prevent_mass_delete blocked ALL deletes, not just mass ones.
--
-- The guard ran `SELECT count(*) FROM <table>` (the TOTAL row count) inside a
-- BEFORE STATEMENT trigger and raised if that total exceeded 10. On public.nonprofits
-- (11 rows) that blocked every DELETE -- even a single-org offboarding or a
-- zero-match delete -- because it never looked at how many rows the statement
-- was actually deleting. Account deletion and GDPR/CCPA erasure were blocked too.
--
-- Fix: count the rows THIS statement deletes via a transition table
-- (REFERENCING OLD TABLE), which Postgres only allows on an AFTER STATEMENT
-- trigger. The threshold stays at the founder's original 10, now applied
-- correctly: deleting up to 10 rows in one statement is allowed; a larger bulk
-- delete is blocked and must disable the trigger in-transaction to override
-- (the documented workaround). Because it is now an AFTER trigger, a blocked
-- mass delete performs the work and is then rolled back by the RAISE, which is
-- acceptable for a rare safeguard trip.
--
-- Two triggers use this function: public.nonprofits and public.nonprofit_grants.

create or replace function public.prevent_mass_delete()
returns trigger
language plpgsql
set search_path to ''
as $function$
DECLARE
    deleted_count INTEGER;
BEGIN
    -- Only the rows this statement is deleting, not the whole table.
    SELECT count(*) INTO deleted_count FROM deleted_rows;
    IF deleted_count > 10 THEN
        RAISE EXCEPTION 'SAFEGUARD: Mass deletion blocked on %.%. This statement would delete % rows (limit 10). Disable the trigger in your transaction to override.',
            TG_TABLE_SCHEMA, TG_TABLE_NAME, deleted_count;
    END IF;
    RETURN NULL;
END;
$function$;

-- Recreate the triggers as AFTER ... REFERENCING OLD TABLE (transition tables are
-- not permitted on BEFORE triggers). The transition table name `deleted_rows`
-- matches what the function reads.
drop trigger if exists prevent_mass_delete_nonprofits on public.nonprofits;
create trigger prevent_mass_delete_nonprofits
  after delete on public.nonprofits
  referencing old table as deleted_rows
  for each statement execute function public.prevent_mass_delete();

drop trigger if exists prevent_mass_delete_grants on public.nonprofit_grants;
create trigger prevent_mass_delete_grants
  after delete on public.nonprofit_grants
  referencing old table as deleted_rows
  for each statement execute function public.prevent_mass_delete();
