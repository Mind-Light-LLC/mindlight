-- 20260701051707_fix_log_admin_action_schema_drift.sql
-- AVAILABILITY FIX: repair public.log_admin_action() after audit_logs schema drift.
--
-- log_admin_action() is the AFTER INSERT/UPDATE/DELETE audit trigger on
-- public.profiles (tr_audit_profiles) and public.nonprofit_events
-- (tr_audit_events). It inserted into audit_logs(actor_id, action, target_table,
-- target_id, payload) -- but the table was redesigned to
-- (user_id, nonprofit_id, action, status, original_data, proposed_data,
-- audit_decision, metadata). Four of the five target columns no longer exist, so
-- the INSERT raised 42703. The function only runs its INSERT under is_admin(), so
-- the breakage was silent for regular users and service-role writes, but ANY
-- write to profiles / nonprofit_events performed by the platform admin via their
-- own JWT failed. status is NOT NULL with no default, which would have broken a
-- naive rewrite too.
--
-- Fix:
--   1. Map onto the real columns (user_id, action, status, original_data,
--      proposed_data, metadata). nonprofit_id is left NULL (profiles has none and
--      the column is a FK to nonprofits) and can be enriched later if wanted.
--   2. Wrap the INSERT in an exception handler so a broken/altered audit schema
--      can NEVER again block the underlying operation -- audit logging is
--      best-effort and must fail soft.
-- Preserves the original is_admin() gate and SECURITY DEFINER behaviour.

create or replace function public.log_admin_action()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if public.is_admin() then
    begin
      insert into public.audit_logs (user_id, action, status, original_data, proposed_data, metadata)
      values (
        auth.uid(),
        tg_table_name || '.' || tg_op,
        'recorded',
        case when tg_op <> 'INSERT' then to_jsonb(old) else null end,
        case when tg_op <> 'DELETE' then to_jsonb(new) else null end,
        jsonb_build_object(
          'target_table', tg_table_name,
          'target_id', case when tg_op = 'DELETE' then old.id::text else new.id::text end
        )
      );
    exception when others then
      -- Best-effort audit: never let a logging failure roll back the real write.
      raise warning 'log_admin_action audit insert failed: %', sqlerrm;
    end;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
