-- 20260601170000_pin_security_definer_search_path.sql
-- HARDENING. Pin search_path on SECURITY DEFINER functions that currently have a mutable
-- search_path (Supabase advisor lint 0011 / function_search_path_mutable). A mutable search_path
-- on a DEFINER function is a privilege-escalation vector. Pinned to 'public' to match the house
-- convention already used by user_has_capability and can_access_nonprofit_id and to preserve
-- resolution of unqualified public references.
--
-- SHIP LAST, after the four critical migrations are verified. HIGHEST TEST BURDEN: functions that
-- reference objects in other schemas (storage, auth, _internal) with unqualified names could break
-- under a pinned 'public' path. Verify track_file_upload, update_storage_usage, trigger_grant_worker
-- in particular. Test with `supabase db reset` locally before prod.

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proconfig is null
      and p.proname in (
        'check_nonprofit_access',
        'fn_audit_log',
        'fn_prune_audit_logs',
        'get_admin_unified_financials',
        'is_platform_admin',
        'lock_grant_queue_item',
        'refresh_my_identity',
        'track_file_upload',
        'track_grant_write',
        'track_pdf_export',
        'trigger_grant_worker',
        'update_storage_usage'
      )
  loop
    execute format('alter function %s set search_path to %L', r.sig, 'public');
  end loop;
end $$;
