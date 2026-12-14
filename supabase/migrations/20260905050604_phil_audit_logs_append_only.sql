-- Make phil_audit_logs an audit log.
--
-- WHAT IT IS TODAY, measured on prod 2026-09-04:
--
--   grantee        privileges
--   anon           DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE
--   authenticated  DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE
--   service_role   DELETE, INSERT, ..., TRUNCATE, UPDATE
--
--   policy                                                  cmd
--   "Phil audit logs are deletable by users with capability"  DELETE
--   "Phil audit logs are updatable by users with capability"  UPDATE
--
-- Both policies admit anyone holding `feature:phil_ai` on the organization. So
-- the record of what Phil did to an organization can be edited and deleted by
-- the same people it records, and by anyone holding the public anon key subject
-- only to that capability check.
--
-- A record its subject can rewrite is not an audit log. It is a notes table with
-- an audit-sounding name, and the name is the dangerous part: an incident
-- responder reading `phil_audit_logs` would reasonably believe they were reading
-- history.
--
-- The table holds ZERO rows and nothing in the codebase reads or writes it
-- (the only mention outside generated types is a stub comment in
-- philV3/core.ts saying the real implementation would write here). So this
-- migration destroys no data and breaks no caller. It is being applied BEFORE
-- the first write rather than after, which is the only cheap moment it will
-- ever have.
--
-- WHY REVOKE **AND** TRIGGER. This repo has already shipped a guard that was one
-- verb too narrow: `prevent_profile_privilege_escalation` installed BEFORE
-- UPDATE only, against a FOR ALL policy, so the attacker simply used INSERT
-- (.claude/rules/security-truth.md). Grants alone are also not enough here,
-- because `pg_default_acl` re-grants everything to anon and authenticated on
-- every new relation, so a future table rebuild would silently reopen this.
-- Two independent mechanisms, covering every mutating verb including TRUNCATE,
-- which a row-level trigger cannot see.

begin;

-- 1. Remove the policies that permit rewriting history.
--    DROP POLICY IF EXISTS so a re-run is a no-op rather than an error.
drop policy if exists "Phil audit logs are deletable by users with capability" on public.phil_audit_logs;
drop policy if exists "Phil audit logs are updatable by users with capability" on public.phil_audit_logs;

-- 2. Remove the privileges behind them. SELECT and INSERT stay: an organization
--    must be able to read its own history, and the Edge runtime must be able to
--    append to it.
revoke update, delete, truncate on public.phil_audit_logs from anon;
revoke update, delete, truncate on public.phil_audit_logs from authenticated;
revoke update, delete, truncate on public.phil_audit_logs from service_role;

-- 3. The backstop, which is the part that survives a re-grant.
create or replace function public.phil_audit_logs_is_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception
    'phil_audit_logs is append-only: % is not permitted on an audit record', tg_op
    using errcode = 'insufficient_privilege',
          hint = 'Correct a wrong record by appending a superseding one, never by editing.';
end;
$$;

comment on function public.phil_audit_logs_is_append_only() is
  'Refuses UPDATE, DELETE and TRUNCATE on phil_audit_logs. Paired with revoked grants because pg_default_acl re-grants everything to anon on new relations, so grants alone can be silently undone.';

drop trigger if exists phil_audit_logs_no_update on public.phil_audit_logs;
create trigger phil_audit_logs_no_update
  before update on public.phil_audit_logs
  for each row execute function public.phil_audit_logs_is_append_only();

drop trigger if exists phil_audit_logs_no_delete on public.phil_audit_logs;
create trigger phil_audit_logs_no_delete
  before delete on public.phil_audit_logs
  for each row execute function public.phil_audit_logs_is_append_only();

-- TRUNCATE is statement-level: a FOR EACH ROW trigger never fires for it, which
-- is exactly how a table gets emptied past a guard that looked complete.
drop trigger if exists phil_audit_logs_no_truncate on public.phil_audit_logs;
create trigger phil_audit_logs_no_truncate
  before truncate on public.phil_audit_logs
  for each statement execute function public.phil_audit_logs_is_append_only();

-- 4. Columns the attribution contract needs and the table does not have.
--    Additive and nullable, so nothing existing is invalidated.
alter table public.phil_audit_logs
  add column if not exists acted_for_profile_id uuid,
  add column if not exists authority text,
  add column if not exists session_id text,
  add column if not exists outcome text;

comment on column public.phil_audit_logs.acted_for_profile_id is
  'The human this action was taken on behalf of. Null only for genuinely unattended system work, which is itself the thing worth noticing.';
comment on column public.phil_audit_logs.authority is
  'What permitted this action: the role, capability or grant relied on. Never model output.';
comment on column public.phil_audit_logs.session_id is
  'Correlates every action in one agent turn, so a turn can be read as a whole.';
comment on column public.phil_audit_logs.outcome is
  'ok | refused | error. Refusals are recorded: a blocked action is evidence a control worked, and its absence is indistinguishable from the control never running.';

commit;
