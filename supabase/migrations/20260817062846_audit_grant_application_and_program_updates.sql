-- Audit coverage for the org's own grant applications, and for program updates.
--
-- THE GAP, introspected against prod 2026-08-17:
--
--   public.grant_opportunities        6706 audit rows  (the SCRAPED funder corpus)
--   public.nonprofit_grant_applications  0 audit rows  (the org's OWN applications)
--
-- The corpus we import is fully audited and the work an organization does on it
-- is not. Programs are audited on INSERT only (audit_dashboard_entity_created,
-- action program_created), so a program EDIT is invisible: budget, KPIs, lead,
-- status, all changeable with no record.
--
-- WHY NOT JUST ATTACH fn_audit_log
--
-- fn_audit_log writes to_jsonb(OLD) AND to_jsonb(NEW), the entire row on both
-- sides. public.audit_logs is ALREADY 141 MB across 15365 rows, about 9.6 KB per
-- row, and that is what those full-row snapshots cost. Grant applications carry
-- draft_content, final_content, answers, question_answers, writing_progress,
-- document_checklist, cited_evidence and eligibility_trail. Attaching
-- fn_audit_log would copy an entire grant narrative into audit_logs twice on
-- every autosave, and would duplicate the org's written work into a second table
-- with a 3650-day retention and its own access rules.
--
-- Today that is cheap only because the data is empty: 7 applications holding 175
-- bytes of narrative between them. It becomes expensive exactly when the product
-- starts working.
--
-- SO: a SLIM variant. It records the FACT of the change, WHO made it, and WHICH
-- fields moved, and it strips the heavy bodies from the snapshots. The names of
-- changed heavy fields are still recorded, so "someone rewrote the narrative at
-- 4pm" is answerable; the narrative itself stays in its own table, which is the
-- only place it belongs.
--
-- This mirrors the changed_fields discipline used by the outbox program triggers
-- in 20260817060950.
--
-- FAIL-CLOSED ON PURPOSE, and this is the one place it differs from the outbox.
-- The outbox triggers wrap their emit so a failed event never blocks a write.
-- An audit trigger must NOT do that: a write that silently escapes the audit log
-- is the failure mode the audit log exists to prevent. Both existing audit
-- functions (fn_audit_log, audit_dashboard_entity_created) are fail-closed and
-- this matches them.
--
-- COVERAGE, chosen to avoid double-logging:
--   nonprofit_grant_applications  INSERT + UPDATE + DELETE   (nothing existed)
--   nonprofit_programs            UPDATE + DELETE only       (INSERT already
--                                 covered by audit_program_created_after_insert,
--                                 which writes action program_created)
--
-- ADDITIVE: no column dropped, no data rewritten, no policy or grant changes.
--
-- No explicit commit in this file: a self-committing migration escapes the
-- transaction a dry run wraps it in.

-- ---------------------------------------------------------------------------
-- The slim audit writer. Shared, with the heavy-column list passed per trigger
-- via TG_ARGV so one function serves both tables and the exclusion list lives
-- next to the trigger it applies to.
-- ---------------------------------------------------------------------------

create or replace function public.fn_audit_log_slim()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_heavy        text[] := coalesce(string_to_array(coalesce(tg_argv[0], ''), ','), '{}');
  v_old          jsonb;
  v_new          jsonb;
  v_changed      text[] := '{}';
  v_heavy_changed text[] := '{}';
  v_key          text;
  v_nonprofit_id text;
  v_entity_id    text;
begin
  v_old := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;

  if tg_op = 'DELETE' then
    v_nonprofit_id := old.nonprofit_id;
    v_entity_id := old.id::text;
  else
    v_nonprofit_id := new.nonprofit_id;
    v_entity_id := new.id::text;
  end if;

  -- Which fields moved. Heavy fields are compared and NAMED but their contents
  -- never reach audit_logs, so "who rewrote the narrative and when" stays
  -- answerable without copying the narrative.
  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_new -> v_key is distinct from v_old -> v_key then
        if v_key = any (v_heavy) then
          v_heavy_changed := array_append(v_heavy_changed, v_key);
        else
          v_changed := array_append(v_changed, v_key);
        end if;
      end if;
    end loop;

    -- A no-op UPDATE (a touch that changed nothing) is not an audit event.
    if array_length(v_changed, 1) is null and array_length(v_heavy_changed, 1) is null then
      return new;
    end if;
  end if;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, metadata
  )
  values (
    (select auth.uid()),
    v_nonprofit_id,
    tg_table_name || '_' || lower(tg_op),
    'completed',
    case when v_old is null then null else v_old - v_heavy end,
    case when v_new is null then null else v_new - v_heavy end,
    jsonb_build_object(
      'entity_type', tg_table_name,
      'entity_id', v_entity_id,
      'changed_fields', to_jsonb(v_changed),
      'heavy_fields_changed', to_jsonb(v_heavy_changed),
      'excluded_fields', to_jsonb(v_heavy),
      'source', 'db-trigger-slim')
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function public.fn_audit_log_slim() is
  'Audit writer that records the FACT and the CHANGED FIELDS of a row change '
  'while stripping heavy bodies (large text and jsonb) from the snapshots. The '
  'heavy column names are passed as TG_ARGV[0], comma separated. Use this '
  'instead of fn_audit_log on any table carrying narrative or document content: '
  'fn_audit_log stores to_jsonb(OLD) and to_jsonb(NEW) whole, which is why '
  'audit_logs reached 141 MB across 15365 rows. Fail-closed by design, matching '
  'the other audit writers: a write must not escape the audit log.';

-- ---------------------------------------------------------------------------
-- nonprofit_grant_applications: INSERT + UPDATE + DELETE (no prior coverage)
--
-- Heavy: every narrative, answer set, checklist and evidence blob. What REMAINS
-- in the snapshot is the decision-relevant spine: status, amounts, dates, the
-- opportunity and program links, assignee, approver, match score.
-- ---------------------------------------------------------------------------

drop trigger if exists tr_audit_slim_grant_applications on public.nonprofit_grant_applications;
create trigger tr_audit_slim_grant_applications
  after insert or update or delete on public.nonprofit_grant_applications
  for each row execute function public.fn_audit_log_slim(
    'draft_content,final_content,answers,question_answers,document_checklist,writing_progress,cited_evidence,eligibility_trail,creation_context,match_reasons,notes'
  );

-- ---------------------------------------------------------------------------
-- nonprofit_programs: UPDATE + DELETE only.
--
-- INSERT is deliberately NOT included. audit_program_created_after_insert
-- already writes action program_created for it, and adding INSERT here would
-- produce two audit rows for one created program.
-- ---------------------------------------------------------------------------

drop trigger if exists tr_audit_slim_programs on public.nonprofit_programs;
create trigger tr_audit_slim_programs
  after update or delete on public.nonprofit_programs
  for each row execute function public.fn_audit_log_slim(
    'workspace_config,kpis,assigned_staff,description,cover_image_url,public_blurb'
  );

-- ---------------------------------------------------------------------------
-- REVOKE EXECUTE from the browser roles.
--
-- Added 2026-08-17, before this file was ever applied. Postgres grants EXECUTE
-- on a new function to PUBLIC by default, and PUBLIC includes anon and
-- authenticated. This function is SECURITY DEFINER and lives in `public`, which
-- both browser roles hold USAGE on, so without these lines it would be created
-- reachable by anyone holding the anon key.
--
-- That is the exact shape SEC-02 counts, and its live baseline is 0
-- (scripts/audit/security_posture_baseline.json). Applying this file unrevoked
-- would take it to 1 and turn `npm run security:posture` red. Worse, that gate
-- needs a live connection and does not run on the automated land path, so the
-- regression would have shipped silently and been discovered by a later audit.
--
-- The practical exploitability is low: a trigger function returning `trigger`
-- errors when invoked directly. Revoking anyway, because "not callable today"
-- is a property of the current Postgres, and the grant is what a future change
-- would be composed against.
--
-- Triggers are unaffected: a trigger executes its function as the table owner,
-- not as the session role, so no EXECUTE grant is consulted.
revoke all on function public.fn_audit_log_slim() from public;
revoke all on function public.fn_audit_log_slim() from anon;
revoke all on function public.fn_audit_log_slim() from authenticated;

-- Prove it inside the same transaction, so a future default-privilege change
-- that makes the revoke a no-op fails this migration rather than passing.
do $$
begin
  if has_function_privilege('anon', 'public.fn_audit_log_slim()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.fn_audit_log_slim()', 'EXECUTE') then
    raise exception
      'revoke did not take: public.fn_audit_log_slim() is still executable by a browser role';
  end if;
end $$;
