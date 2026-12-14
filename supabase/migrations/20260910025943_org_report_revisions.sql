-- Save report parents and checkpoints atomically; preserve financial access on generic artifact routes.
-- Apply before dependent report-editor code. Existing generic artifacts keep their permissive policies.
begin;
alter table public.org_artifact_versions add column if not exists request_digest text;

create or replace function public.can_access_org_report(target_nonprofit_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.nonprofit_team t where t.nonprofit_id = target_nonprofit_id
      and t.profile_id = auth.uid() and t.status = 'active'
  ) and public.user_has_capability(target_nonprofit_id, 'feature:financial_command_center')
$$;
create or replace function public.org_report_version_access(target_artifact_id uuid, target_nonprofit_id text, writing boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_artifacts a
    where a.id = target_artifact_id and a.nonprofit_id = target_nonprofit_id and (
      (a.kind <> 'nonprofit_report' and a.doc #> '{attrs,reporting}' is null)
      or (not writing and a.deleted_at is null and public.can_access_org_report(a.nonprofit_id))))
$$;
revoke all on function public.can_access_org_report(text) from public, anon, authenticated;
revoke all on function public.org_report_version_access(uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.can_access_org_report(text) to authenticated, anon;
grant execute on function public.org_report_version_access(uuid,text,boolean) to authenticated, anon;

create policy org_report_select_guard on public.org_artifacts as restrictive for select to authenticated, anon
using ((kind <> 'nonprofit_report' and doc #> '{attrs,reporting}' is null)
  or (deleted_at is null and public.can_access_org_report(nonprofit_id)));
create policy org_report_insert_guard on public.org_artifacts as restrictive for insert to authenticated
with check (kind <> 'nonprofit_report' and doc #> '{attrs,reporting}' is null);
create policy org_report_update_guard on public.org_artifacts as restrictive for update to authenticated
using (kind <> 'nonprofit_report' and doc #> '{attrs,reporting}' is null)
with check (kind <> 'nonprofit_report' and doc #> '{attrs,reporting}' is null);
create policy org_report_delete_guard on public.org_artifacts as restrictive for delete to authenticated
using (kind <> 'nonprofit_report' and doc #> '{attrs,reporting}' is null);
create policy org_report_version_select_guard on public.org_artifact_versions as restrictive for select to authenticated, anon
using (public.org_report_version_access(artifact_id,nonprofit_id,false));
create policy org_report_version_insert_guard on public.org_artifact_versions as restrictive for insert to authenticated
with check (doc #> '{attrs,reporting}' is null and public.org_report_version_access(artifact_id,nonprofit_id,true));
create policy org_report_version_update_guard on public.org_artifact_versions as restrictive for update to authenticated
using (doc #> '{attrs,reporting}' is null and public.org_report_version_access(artifact_id,nonprofit_id,true))
with check (doc #> '{attrs,reporting}' is null and public.org_report_version_access(artifact_id,nonprofit_id,true));
create policy org_report_version_delete_guard on public.org_artifact_versions as restrictive for delete to authenticated
using (doc #> '{attrs,reporting}' is null and public.org_report_version_access(artifact_id,nonprofit_id,true));

create or replace function public.save_org_report_revision(
  p_nonprofit_id text, p_artifact_id uuid, p_expected_version integer,
  p_request_id uuid, p_action text, p_doc jsonb
) returns jsonb language plpgsql security definer set search_path = '' set lock_timeout = '5s' as $$
declare
  actor uuid := auth.uid();
  parent public.org_artifacts%rowtype;
  saved public.org_artifact_versions%rowtype;
  metadata jsonb := p_doc #> '{attrs,reporting}';
  document jsonb;
  stamp timestamptz := clock_timestamp();
  next_version integer;
  digest text;
  scope_keys text[] := array['recipient','dueOn','preparer','reviewer'];
begin
  if actor is null or not public.can_access_org_report(p_nonprofit_id) then
    raise exception using errcode = '42501', message = 'Active financial reporting membership required';
  end if;
  if p_artifact_id is null or p_request_id is null or p_expected_version is null or p_expected_version < 0
    or p_action is null or p_action not in ('save','refresh','review') or p_doc is null
    or octet_length(p_doc::text) > 5242880
    or p_doc->>'type' is distinct from 'doc' or jsonb_typeof(p_doc->'content') is distinct from 'array'
    or metadata->>'schemaVersion' is distinct from '1'
    or metadata->>'reportId' is distinct from p_artifact_id::text
    or metadata#>>'{scope,nonprofitId}' is distinct from p_nonprofit_id
    or coalesce(length(trim(metadata->>'title')),0) = 0
    or jsonb_typeof(metadata->'metrics') is distinct from 'array'
    or jsonb_typeof(metadata->'sources') is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Invalid report identity, structure or size';
  end if;
  if exists (select 1 from jsonb_array_elements(metadata->'sources') s where s->>'nonprofitId' is distinct from p_nonprofit_id)
    or exists (select 1 from jsonb_array_elements(metadata->'metrics') m where m->>'nonprofitId' is distinct from p_nonprofit_id) then
    raise exception using errcode = '22023', message = 'Report source organization mismatch';
  end if;
  digest := encode(sha256(convert_to(jsonb_build_object('action',p_action,'expectedVersion',p_expected_version,'doc',p_doc)::text,'UTF8')),'hex');
  -- Serialize first saves too, when no parent row exists to lock yet.
  perform pg_advisory_xact_lock(hashtextextended(p_artifact_id::text,0));
  select * into parent from public.org_artifacts where id = p_artifact_id for update;
  if found and (parent.nonprofit_id <> p_nonprofit_id or parent.kind <> 'nonprofit_report' or parent.deleted_at is not null) then
    raise exception using errcode = '42501', message = 'Report is unavailable for this organization';
  end if;
  select * into saved from public.org_artifact_versions where id = p_request_id;
  if found then
    if saved.artifact_id <> p_artifact_id or saved.nonprofit_id <> p_nonprofit_id
      or saved.created_by is distinct from actor or saved.request_digest is distinct from digest
      or saved.version <> p_expected_version + 1 then
      raise exception using errcode = '22023', message = 'Save request identity was reused with different content';
    end if;
  else
    if (parent.id is null and p_expected_version <> 0)
      or (parent.id is not null and parent.version <> p_expected_version) then
      raise exception using errcode = '40001', message = 'Report revision changed';
    end if;
    if p_action = 'review' and (parent.id is null or
      (parent.doc #- '{attrs,reporting,review}') is distinct from (p_doc #- '{attrs,reporting,review}')) then
      raise exception using errcode = '22023', message = 'Review requires the unchanged saved content';
    end if;
    if parent.id is not null and p_action = 'save' and (
      (parent.doc #> '{attrs,reporting,metrics}') is distinct from metadata->'metrics'
      or (parent.doc #> '{attrs,reporting,sources}') is distinct from metadata->'sources'
      or ((parent.doc #> '{attrs,reporting,scope}') - scope_keys) is distinct from ((metadata->'scope') - scope_keys)) then
      raise exception using errcode = '22023', message = 'Use explicit source refresh to change bound report data';
    end if;
    next_version := p_expected_version + 1;
    document := jsonb_set(p_doc,'{attrs,reporting,review}',jsonb_build_object(
      'status',case when p_action = 'review' then 'reviewed' else 'draft' end,
      'reviewerId',case when p_action = 'review' then actor::text end,
      'reviewedRevision',case when p_action = 'review' then next_version end,
      'reviewedAt',case when p_action = 'review' then stamp end,
      'reviewedArtifactId',case when p_action = 'review' then p_artifact_id::text end,
      'reviewedCheckpointId',case when p_action = 'review' then p_request_id::text end));
    if parent.id is null then
      insert into public.org_artifacts (id,nonprofit_id,kind,title,doc,version,created_by,created_at,updated_at)
      values (p_artifact_id,p_nonprofit_id,'nonprofit_report',metadata->>'title',document,next_version,actor,stamp,stamp);
    else
      update public.org_artifacts set doc = document, title = metadata->>'title', version = next_version,
        lifecycle_state = case when p_action = 'review' then 'approved' else 'draft' end,
        updated_at = stamp, visibility = 'internal', published_at = null where id = p_artifact_id;
    end if;
    insert into public.org_artifact_versions (id,artifact_id,nonprofit_id,version,doc,reason,created_by,created_at,updated_at,request_digest)
    values (p_request_id,p_artifact_id,p_nonprofit_id,next_version,document,
      case when p_action = 'review' then 'approved' when p_action = 'refresh' then 'generated' else 'checkpoint' end,
      actor,stamp,stamp,digest) returning * into saved;
  end if;
  return jsonb_build_object('artifactId',saved.artifact_id,'nonprofitId',saved.nonprofit_id,
    'checkpointId',saved.id,'version',saved.version,'savedAt',saved.created_at,'actorId',saved.created_by,'doc',saved.doc);
end $$;
revoke all on function public.save_org_report_revision(text,uuid,integer,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_org_report_revision(text,uuid,integer,uuid,text,jsonb) to authenticated;
commit;
