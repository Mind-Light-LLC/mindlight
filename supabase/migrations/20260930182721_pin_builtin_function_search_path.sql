-- Pin search_path on the six invoker functions the advisor flags
-- (function_search_path_mutable). Each body uses only built-ins:
-- raise, regexp_matches, trim, to_tsvector, array_to_string, unnest.
-- pg_catalog is enough. No public table is referenced.

-- public.bmf_income_amt(jsonb) was created on production by hand and no
-- earlier migration declares it, so a fresh database built from this
-- directory stopped at the alter below. The definition here is the live
-- one, read from production by pg_get_functiondef on 2026-10-21 (owner
-- postgres, default execute grants). Production already recorded this
-- version and never re-runs it, so this create only ever runs on a fresh
-- database, where it matches production and the alter below is a no-op.
-- Four expression indexes on public.nonprofits_bmf_raw use it on
-- production and are not captured here.
create or replace function public.bmf_income_amt(p jsonb)
returns numeric
language sql
immutable
parallel safe
set search_path = pg_catalog
as $function$
  SELECT CASE
    WHEN (p->>'INCOME_AMT') ~ '^[0-9]+(\.[0-9]+)?$' THEN (p->>'INCOME_AMT')::numeric
    ELSE NULL
  END
$function$;

alter function public.phil_audit_logs_is_append_only() set search_path = pg_catalog;
alter function public.mlf_derive_us_state(text) set search_path = pg_catalog;
alter function public.bmf_income_amt(jsonb) set search_path = pg_catalog;
alter function public.governed_actions_prevent_destructive() set search_path = pg_catalog;
alter function public.search_join(text[]) set search_path = pg_catalog;
alter function public.search_or_tsquery(text) set search_path = pg_catalog;
