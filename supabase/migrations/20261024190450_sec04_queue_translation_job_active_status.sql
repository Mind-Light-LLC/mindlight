-- 20261024190450_sec04_queue_translation_job_active_status.sql
--
-- Allocated by: npm run migrations:new -- sec04_queue_translation_job_active_status
--
-- Closes the remaining status = 'active' omission noted in
-- docs/engineering/SECURITY_DEFINER_RPC_AUDIT.md (line 266) and deferred from
-- 20260805010918_sec04_queue_translation_job_null_admin.sql (lines 59 to 63):
--
--   public.queue_translation_job(text, text, text, text, text, jsonb) checked
--   membership in public.nonprofit_team without filtering on nt.status = 'active'.
--   A deactivated or pending team row therefore continued to pass the guard and
--   queue translation jobs against the organisation under SECURITY DEFINER.
--
-- Every other SECURITY DEFINER function and RLS helper in public
-- (can_access_nonprofit_id, is_teammate, get_phil_llm_health,
-- is_phil_llm_health_viewer, refresh_foundation_matches_for_nonprofit,
-- ensure_default_channel, get_or_create_dm_channel, track_file_upload,
-- track_pdf_export) now requires status = 'active'. This migration aligns
-- queue_translation_job with the rest of the surface.
--
-- Signature, return type, search_path (''), grants, and error messages are
-- unchanged. Not destructive: one CREATE OR REPLACE FUNCTION.

create or replace function public.queue_translation_job(
    target_nonprofit_id text,
    target_entity_type text,
    target_entity_id text,
    job_source_locale text,
    job_target_locale text,
    job_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
    new_job_id uuid;
begin
    if auth.uid() is null then
        raise exception 'Authentication required';
    end if;

    if target_nonprofit_id is not null
       and not coalesce(public.is_admin(), false)
       and not exists (
         select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = target_nonprofit_id
           and nt.profile_id = auth.uid()
           and nt.status = 'active'
       ) then
        raise exception 'Forbidden: You do not have access to this nonprofit';
    end if;

    insert into public.translation_jobs (
        nonprofit_id, entity_type, entity_id, source_locale, target_locale, payload, requested_by
    )
    values (
        target_nonprofit_id, target_entity_type, target_entity_id,
        coalesce(job_source_locale, 'en'), job_target_locale,
        coalesce(job_payload, '{}'::jsonb), auth.uid()
    )
    returning id into new_job_id;

    return new_job_id;
end;
$function$;

comment on function public.queue_translation_job(text, text, text, text, text, jsonb) is
  'Queues a translation job for an organisation where the caller holds an active team seat, '
  'or for a platform admin, or with a null organisation id for a global job. SEC-04.';
