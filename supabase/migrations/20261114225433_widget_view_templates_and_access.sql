-- 20261114225433_widget_view_templates_and_access.sql
-- Custom chart and figure view widgets ("Build with Phil"):
-- 1. Widen task_templates_kind_check to accept kind = 'view'.
-- 2. Add task_installs.viewer_scope so an author or org leader can narrow who on
--    the team sees a custom view card (intersected with dataset role clearance).
-- 3. Add save_custom_view_widget and publish_shared_widget_template RPCs with
--    dataset tier clearance, feature-flag check, leadership check, and verified
--    organization gating for public template sharing.

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_templates'::regclass
      and conname = 'task_templates_kind_check'
      and pg_get_constraintdef(oid) not like '%''view''%'
  ) then
    alter table public.task_templates drop constraint task_templates_kind_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_templates'::regclass
      and conname = 'task_templates_kind_check'
  ) then
    alter table public.task_templates
      add constraint task_templates_kind_check
      check (kind in ('tool', 'task', 'kit', 'view'));
  end if;
end $$;

alter table public.task_installs
  add column if not exists viewer_scope text not null default 'all_allowed';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_installs'::regclass
      and conname = 'task_installs_viewer_scope_check'
  ) then
    alter table public.task_installs
      add constraint task_installs_viewer_scope_check
      check (viewer_scope in ('all_allowed', 'staff_and_up', 'directors_and_up', 'leadership_only'));
  end if;
end $$;

grant update (viewer_scope) on public.task_installs to authenticated;

comment on column public.task_installs.viewer_scope is
  'Team visibility scope for an installed card, intersected with dataset role clearance.';

create or replace function public.save_custom_view_widget(
  p_nonprofit_id text,
  p_descriptor jsonb,
  p_viewer_scope text default 'all_allowed',
  p_page_id uuid default null,
  p_provider text default null,
  p_model_id text default null,
  p_prompt_sha256 text default null,
  p_proposed_at timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_tier integer := 99;
  v_tab text;
  v_title text;
  v_subtitle text;
  v_units smallint := 2;
  v_dataset text;
  v_mark text;
  v_clearance text := 'hidden';
  v_has_provenance boolean := false;
  v_template_id uuid;
  v_install_id uuid;
begin
  if v_actor is null or p_nonprofit_id is null or btrim(p_nonprofit_id) = '' then
    raise exception 'Sign in with an organization to save a card'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.org_feature_flags f
    where f.nonprofit_id = p_nonprofit_id
      and f.flag_key = 'cards.build_with_phil'
      and f.enabled
      and f.deleted_at is null
  ) then
    raise exception 'Custom view cards are not enabled for this organization'
      using errcode = '42501';
  end if;

  select candidate.role_key, min(public.nonprofit_team_role_tier(candidate.role_key))
    into v_role, v_tier
  from (
    select lower(btrim(coalesce(nullif(btrim(t.operator_role), ''), t.role))) as role_key
    from public.nonprofit_team t
    where t.nonprofit_id = p_nonprofit_id
      and t.profile_id = v_actor
      and t.status = 'active'
    union all
    select lower(btrim(a.role)) as role_key
    from public.nonprofit_admins a
    where a.nonprofit_id = p_nonprofit_id
      and a.user_id = v_actor
      and a.status = 'active'
  ) as candidate
  where candidate.role_key is not null and candidate.role_key <> ''
  group by candidate.role_key
  order by min(public.nonprofit_team_role_tier(candidate.role_key)) asc
  limit 1;

  if v_tier is null or v_tier > 6 then
    raise exception 'Active organization membership is required to save a card'
      using errcode = '42501';
  end if;

  if p_viewer_scope is null or p_viewer_scope not in (
    'all_allowed', 'staff_and_up', 'directors_and_up', 'leadership_only'
  ) then
    raise exception 'Viewer scope is invalid'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_descriptor) is distinct from 'object'
    or p_descriptor -> 'version' is distinct from '1'::jsonb
    or coalesce(p_descriptor ->> 'kind', '') <> 'view'
    or coalesce(p_descriptor ->> 'tab', '') not in ('home', 'grants', 'donors', 'programs', 'financials')
    or jsonb_typeof(p_descriptor -> 'spec') is distinct from 'object'
    or pg_column_size(p_descriptor) > 65536
    or exists (
      select 1 from jsonb_object_keys(p_descriptor) as k(key)
      where k.key not in ('version', 'kind', 'title', 'subtitle', 'tab', 'units', 'spec')
    ) then
    raise exception 'View card descriptor is invalid'
      using errcode = '22023';
  end if;

  v_tab := p_descriptor ->> 'tab';
  v_title := btrim(coalesce(p_descriptor ->> 'title', ''));
  v_subtitle := left(btrim(coalesce(p_descriptor ->> 'subtitle', 'Custom view card')), 500);
  if char_length(v_title) not between 3 and 80 then
    raise exception 'Card title must be 3 to 80 characters'
      using errcode = '22023';
  end if;
  if v_subtitle = '' then
    v_subtitle := v_title;
  end if;

  if p_descriptor ? 'units' then
    if jsonb_typeof(p_descriptor -> 'units') <> 'number'
      or (p_descriptor ->> 'units')::integer not in (1, 2, 4) then
      raise exception 'Card size units must be 1, 2, or 4'
        using errcode = '22023';
    end if;
    v_units := (p_descriptor ->> 'units')::smallint;
  end if;

  v_dataset := coalesce(p_descriptor -> 'spec' ->> 'dataset', '');
  v_mark := coalesce(p_descriptor -> 'spec' ->> 'mark', '');
  if v_dataset not in ('grants', 'donors', 'donations', 'programs', 'funds', 'transactions', 'work_items')
    or v_mark not in ('gantt', 'bars', 'rings', 'sankey', 'funnel', 'battery', 'area', 'meters', 'table') then
    raise exception 'View dataset or chart mark is unsupported'
      using errcode = '22023';
  end if;

  if v_dataset in ('donors', 'donations') then
    if v_tier = 0 or v_role in ('admin', 'development_director') then
      v_clearance := 'full';
    elsif v_tier between 1 and 4 then
      v_clearance := 'summary';
    else
      v_clearance := 'hidden';
    end if;
  elsif v_dataset in ('funds', 'transactions') then
    if v_tier between 0 and 2 then
      v_clearance := 'full';
    elsif v_tier in (3, 4) then
      v_clearance := 'summary';
    else
      v_clearance := 'hidden';
    end if;
  elsif v_dataset in ('grants', 'work_items') then
    if v_tier between 0 and 4 then
      v_clearance := 'full';
    else
      v_clearance := 'summary';
    end if;
  else
    v_clearance := 'full';
  end if;

  if v_clearance = 'hidden' then
    raise exception 'Your role does not have permission to view this dataset'
      using errcode = '42501';
  end if;

  if v_clearance = 'summary' and v_mark = 'table' then
    raise exception 'Summary-only access cannot save an individual row table for this dataset'
      using errcode = '42501';
  end if;

  if p_page_id is not null and not exists (
    select 1 from public.workspace_pages wp
    where wp.id = p_page_id
      and wp.nonprofit_id = p_nonprofit_id
      and wp.workspace_tab = v_tab
      and wp.archived_at is null
      and wp.deleted_at is null
  ) then
    raise exception 'Target workspace page was not found'
      using errcode = '22023';
  end if;

  if num_nonnulls(p_provider, p_model_id, p_prompt_sha256, p_proposed_at) = 4 then
    if p_provider not in ('anthropic', 'openai')
      or char_length(btrim(p_model_id)) not between 1 and 160
      or p_prompt_sha256 !~ '^[0-9a-f]{64}$' then
      raise exception 'Model attribution is invalid'
        using errcode = '22023';
    end if;
    v_has_provenance := true;
  elsif num_nonnulls(p_provider, p_model_id, p_prompt_sha256, p_proposed_at) <> 0 then
    raise exception 'Model attribution must be complete or omitted'
      using errcode = '22023';
  end if;

  insert into public.task_templates (
    author_nonprofit_id, author_user_id, name, summary, instructions,
    allowed_actions, schedule, schedule_event, default_level, size_units,
    visibility, review_status, current_version, kind, descriptor,
    proposal_provider, proposal_model_id, proposal_prompt_sha256,
    proposal_created_at, proposal_confirmed_by, proposal_confirmed_at
  ) values (
    p_nonprofit_id, v_actor, v_title, v_subtitle,
    'Stateless view card (' || v_dataset || ' ' || v_mark || '). Runs no actions.',
    array[]::text[], 'on_request', null, 'suggest', v_units,
    'private', 'draft', 1, 'view', p_descriptor,
    case when v_has_provenance then p_provider else null end,
    case when v_has_provenance then btrim(p_model_id) else null end,
    case when v_has_provenance then p_prompt_sha256 else null end,
    case when v_has_provenance then p_proposed_at else null end,
    case when v_has_provenance then v_actor else null end,
    case when v_has_provenance then now() else null end
  ) returning id into v_template_id;

  insert into public.task_template_versions (
    template_id, version, author_nonprofit_id, instructions, allowed_actions,
    schedule, schedule_event, default_level, size_units
  ) values (
    v_template_id, 1, p_nonprofit_id,
    'Stateless view card (' || v_dataset || ' ' || v_mark || '). Runs no actions.',
    array[]::text[], 'on_request', null, 'suggest', v_units
  );

  insert into public.task_installs (
    nonprofit_id, template_id, pinned_version, level, enabled,
    installed_by, added_by, tab, page_id, viewer_scope
  ) values (
    p_nonprofit_id, v_template_id, 1, 'suggest', true,
    v_actor, v_actor, v_tab, p_page_id, p_viewer_scope
  ) returning id into v_install_id;

  return jsonb_build_object(
    'templateId', v_template_id,
    'installId', v_install_id
  );
end;
$$;

revoke all on function public.save_custom_view_widget(
  text, jsonb, text, uuid, text, text, text, timestamptz
) from public, anon;
grant execute on function public.save_custom_view_widget(
  text, jsonb, text, uuid, text, text, text, timestamptz
) to authenticated;

create or replace function public.publish_shared_widget_template(
  p_nonprofit_id text,
  p_template_id uuid,
  p_shared boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_is_leader boolean := false;
  v_verification text;
begin
  if v_actor is null or p_nonprofit_id is null or p_template_id is null then
    raise exception 'Sign in with an organization to manage template sharing'
      using errcode = '42501';
  end if;

  select (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = v_actor
        and t.status = 'active'
        and lower(btrim(coalesce(nullif(btrim(t.operator_role), ''), t.role, '')))
          in ('owner', 'founder', 'executive_director', 'admin')
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = v_actor
        and a.status = 'active'
        and lower(btrim(a.role)) in ('owner', 'admin')
    )
  ) into v_is_leader;

  if not v_is_leader then
    raise exception 'Only leadership can share cards publicly'
      using errcode = '42501';
  end if;

  if p_shared then
    select n.verification_status
      into v_verification
    from public.nonprofits n
    where n.id = p_nonprofit_id;

    if coalesce(v_verification, '') not in ('document_verified', 'fully_verified') then
      raise exception 'Organization verification is required before sharing templates publicly'
        using errcode = '42501';
    end if;
  end if;

  update public.task_templates tt
  set visibility = case when p_shared then 'shared' else 'private' end,
      review_status = case when p_shared then 'listed' else 'draft' end
  where tt.id = p_template_id
    and tt.author_nonprofit_id = p_nonprofit_id
    and tt.kind = 'view'
    and tt.deleted_at is null;

  if not found then
    raise exception 'View card template was not found for this organization'
      using errcode = '42501';
  end if;

  return jsonb_build_object(
    'templateId', p_template_id,
    'shared', p_shared
  );
end;
$$;

revoke all on function public.publish_shared_widget_template(
  text, uuid, boolean
) from public, anon;
grant execute on function public.publish_shared_widget_template(
  text, uuid, boolean
) to authenticated;
