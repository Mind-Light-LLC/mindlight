-- 20261118005338_enable_rollout_flags_default_on.sql
--
-- Allocated by: npm run migrations:new -- enable_rollout_flags_default_on (live ledger consulted).
--
-- WHY. Dishant authorized turning ON all dark-gated per-organization rollout
-- feature flags across all organizations while keeping ONLY phil.training_consent
-- strictly opt-in (enabled = true) and keeping enabled = false rows in
-- public.org_feature_flags as an explicit per-organization kill switch.
--
-- Live introspection of production (zdcbqrqriawuutsbambd) across pg_policy,
-- pg_views, pg_matviews, and pg_proc confirmed zero RLS policies gate on a
-- rollout flag_key, and exactly three live SQL functions hard-require an
-- enabled = true row in public.org_feature_flags for rollout flags:
--   1. public.save_custom_view_widget      (cards.build_with_phil)
--   2. public.create_reviewed_widget_template (widgets)
--   3. public.task_chains_ensure           (widgets)
--
-- public.set_phil_training_consent (20261110191428_phil_training_consent_gate.sql)
-- is intentionally NOT touched so phil.training_consent stays opt-in.
--
-- WHAT THIS ADDS / UPDATES (additive only, zero table or policy drops):
--   - _internal.org_flag_disabled_by_kill_switch(text, text): locked SECURITY
--     DEFINER helper returning true only when a live (deleted_at IS NULL) row
--     with enabled = false exists for (nonprofit_id, flag_key). Also serves as
--     the new catalog object by which applyMigrations.mjs (verifyOnly) proves
--     whether this migration has been applied on production.
--   - public.save_custom_view_widget(text, jsonb, text, uuid, text, text, text, timestamptz):
--     checks active seat membership and role tier first, then blocks only when
--     cards.build_with_phil is explicitly disabled via kill switch; tightens
--     privileges by revoking EXECUTE from service_role in addition to PUBLIC/anon.
--   - public.create_reviewed_widget_template(text, jsonb, text, text, text, timestamptz):
--     checks active seat membership on p_nonprofit_id first under SECURITY INVOKER,
--     then blocks only when widgets has an enabled = false kill-switch row, while
--     preserving task_templates_insert and task_template_versions_insert admin RLS;
--     tightens privileges by revoking EXECUTE from service_role in addition to PUBLIC/anon.
--   - public.task_chains_ensure(text, boolean): skips with flag_off only when
--     widgets has a live enabled = false kill-switch row, preserving service_role-only
--     execution and live task_installs gating.

create or replace function _internal.org_flag_disabled_by_kill_switch(
  p_nonprofit_id text,
  p_flag_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.org_feature_flags f
     where f.nonprofit_id = p_nonprofit_id
       and f.flag_key = p_flag_key
       and not f.enabled
       and f.deleted_at is null
  );
$function$;

revoke all on function _internal.org_flag_disabled_by_kill_switch(text, text) from public;
revoke all on function _internal.org_flag_disabled_by_kill_switch(text, text) from anon;
revoke all on function _internal.org_flag_disabled_by_kill_switch(text, text) from authenticated;
revoke all on function _internal.org_flag_disabled_by_kill_switch(text, text) from service_role;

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

  if _internal.org_flag_disabled_by_kill_switch(p_nonprofit_id, 'cards.build_with_phil') then
    raise exception 'Custom view cards are not enabled for this organization'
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
) from public, anon, service_role;
grant execute on function public.save_custom_view_widget(
  text, jsonb, text, uuid, text, text, text, timestamptz
) to authenticated;

create or replace function public.create_reviewed_widget_template(
  p_nonprofit_id text,
  p_descriptor jsonb,
  p_provider text,
  p_model_id text,
  p_prompt_sha256 text,
  p_proposed_at timestamptz
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_kind text;
  v_title text;
  v_summary text;
  v_instructions text;
  v_schedule text := 'on_request';
  v_schedule_event text;
  v_level text := 'suggest';
  v_units smallint := 1;
  v_actions text[] := array[]::text[];
  v_event text;
  v_cron text;
  v_template_id uuid;
begin
  if v_actor is null or p_nonprofit_id is null or btrim(p_nonprofit_id) = '' then
    raise exception 'Sign in with an organization to save a widget'
      using errcode = '42501';
  end if;

  if not (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = v_actor
        and t.status = 'active'
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = v_actor
        and a.status = 'active'
    )
  ) then
    raise exception 'Active organization membership is required to save a widget'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.org_feature_flags f
    where f.nonprofit_id = p_nonprofit_id
      and f.flag_key = 'widgets'
      and not f.enabled
      and f.deleted_at is null
  ) then
    raise exception 'Widgets are not enabled for this organization'
      using errcode = '42501';
  end if;

  if p_provider is null or p_provider not in ('anthropic', 'openai')
    or p_model_id is null or char_length(btrim(p_model_id)) not between 1 and 160
    or p_prompt_sha256 is null or p_prompt_sha256 !~ '^[0-9a-f]{64}$'
    or p_proposed_at is null then
    raise exception 'Model attribution is incomplete' using errcode = '22023';
  end if;
  if jsonb_typeof(p_descriptor) is distinct from 'object'
    or p_descriptor -> 'version' is distinct from '1'::jsonb
    or coalesce(p_descriptor ->> 'kind', '') not in ('task', 'tool')
    or coalesce(p_descriptor ->> 'tab', '') not in
      ('programs', 'grants', 'donors', 'financials') then
    raise exception 'Widget descriptor is not supported' using errcode = '22023';
  end if;

  v_kind := p_descriptor ->> 'kind';
  v_title := btrim(coalesce(p_descriptor ->> 'title', ''));
  if char_length(v_title) not between 3 and 80 then
    raise exception 'Widget title must be 3 to 80 characters' using errcode = '22023';
  end if;

  if v_kind = 'tool' then
    if p_descriptor ->> 'tab' <> 'programs'
      or exists (
        select 1 from jsonb_object_keys(p_descriptor) as k(key)
        where k.key not in ('version', 'kind', 'title', 'tab', 'part', 'config')
      )
      or coalesce(p_descriptor ->> 'part', '') not in (
        'inventory_catalog', 'field_sites', 'volunteer_shifts', 'kpi_strip',
        'quick_links', 'staged_records', 'confidential_notes'
      )
      or p_descriptor -> 'config' is distinct from '{}'::jsonb then
      raise exception 'Program tool must use a closed module and empty configuration'
        using errcode = '22023';
    end if;
    v_summary := 'Program tool: ' || (p_descriptor ->> 'part');
    v_instructions := 'Show this program module. It cannot run actions.';
  else
    if exists (
      select 1 from jsonb_object_keys(p_descriptor) as k(key)
      where k.key not in (
        'version', 'kind', 'title', 'tab', 'trigger', 'reads', 'actions',
        'forbids', 'defaultLevel', 'units', 'summary'
      )
    ) or jsonb_typeof(p_descriptor -> 'trigger') is distinct from 'object'
      or jsonb_typeof(p_descriptor -> 'reads') is distinct from 'array'
      or jsonb_typeof(p_descriptor -> 'actions') is distinct from 'array'
      or jsonb_typeof(p_descriptor -> 'forbids') is distinct from 'array'
      or coalesce(p_descriptor ->> 'defaultLevel', '') not in ('suggest', 'approve')
      or (
        p_descriptor -> 'units' is distinct from '1'::jsonb
        and p_descriptor -> 'units' is distinct from '4'::jsonb
      ) then
      raise exception 'Task descriptor has an invalid shape' using errcode = '22023';
    end if;

    v_summary := btrim(coalesce(p_descriptor ->> 'summary', ''));
    if char_length(v_summary) not between 1 and 240
      or jsonb_array_length(p_descriptor -> 'actions') not between 1 and 20
      or jsonb_array_length(p_descriptor -> 'reads') > 20
      or jsonb_array_length(p_descriptor -> 'forbids') > 6 then
      raise exception 'Task summary or permission list is invalid' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_descriptor -> 'reads') as e(value)
      where jsonb_typeof(e.value) <> 'string'
        or e.value #>> '{}' !~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'
    ) or exists (
      select 1 from jsonb_array_elements(p_descriptor -> 'actions') as e(value)
      where jsonb_typeof(e.value) <> 'string'
        or e.value #>> '{}' not in (
          'campaign-create', 'campaign-list', 'campaign-progress',
          'donor-add', 'donor-giving-trends', 'donor-list',
          'event-create', 'event-list', 'event-list-rsvps',
          'financial-budget', 'financial-funds', 'financial-transactions',
          'grant-create', 'grant-draft-proposal', 'grant-list',
          'grant-save-to-workspace', 'member-task-assign', 'program-create',
          'program-list', 'sid-expense-intake', 'sid-overhead-setup',
          'sid-vendor-add', 'team-chart', 'team-invite', 'team-list',
          'volunteer-opportunity-create'
        )
    ) or exists (
      select 1 from jsonb_array_elements(p_descriptor -> 'forbids') as e(value)
      where jsonb_typeof(e.value) <> 'string'
        or e.value #>> '{}' not in (
          'send_email', 'send_sms', 'post_publicly', 'move_money',
          'delete_records', 'read_confidential_notes'
        )
    ) then
      raise exception 'Task requests an unknown read or action' using errcode = '22023';
    end if;

    v_event := p_descriptor -> 'trigger' ->> 'event';
    v_cron := p_descriptor -> 'trigger' ->> 'schedule';
    if v_event is not null and v_cron is null
      and p_descriptor -> 'trigger' = jsonb_build_object('event', v_event)
      and v_event in (
        'gift.received', 'donor.lapsed', 'fund.restriction_expiring',
        'grant.deadline_approaching', 'grant.report_due', 'event.rsvp_received',
        'event.ended', 'team.member_joined', 'map.donor_arrived'
      ) then
      v_schedule := 'on_event';
      v_schedule_event := v_event;
    elsif v_cron is not null and v_event is null
      and p_descriptor -> 'trigger' = jsonb_build_object('schedule', v_cron)
      and char_length(v_cron) <= 120
      and v_cron ~ '^[0-9*/,-]+( [0-9*/,-]+){4}$' then
      v_schedule := 'on_request';
    else
      raise exception 'Task trigger is invalid' using errcode = '22023';
    end if;
    select array_agg(e.value order by e.position) into v_actions
      from jsonb_array_elements_text(p_descriptor -> 'actions')
        with ordinality as e(value, position);
    v_instructions := v_summary;
    v_level := p_descriptor ->> 'defaultLevel';
    v_units := (p_descriptor ->> 'units')::smallint;
  end if;

  insert into public.task_templates (
    author_nonprofit_id, author_user_id, name, summary, instructions,
    allowed_actions, schedule, schedule_event, default_level, size_units,
    visibility, review_status, current_version, kind, descriptor,
    proposal_provider, proposal_model_id, proposal_prompt_sha256,
    proposal_created_at, proposal_confirmed_by, proposal_confirmed_at
  ) values (
    p_nonprofit_id, v_actor, v_title, v_summary, v_instructions,
    v_actions, v_schedule, v_schedule_event, v_level, v_units,
    'private', 'draft', 1, v_kind, p_descriptor,
    p_provider, btrim(p_model_id), p_prompt_sha256,
    p_proposed_at, v_actor, now()
  ) returning id into v_template_id;

  insert into public.task_template_versions (
    template_id, version, author_nonprofit_id, instructions, allowed_actions,
    schedule, schedule_event, default_level, size_units
  ) values (
    v_template_id, 1, p_nonprofit_id, v_instructions, v_actions,
    v_schedule, v_schedule_event, v_level, v_units
  );
  return v_template_id;
end;
$$;

revoke all on function public.create_reviewed_widget_template(
  text, jsonb, text, text, text, timestamptz
) from public, anon, service_role;
grant execute on function public.create_reviewed_widget_template(
  text, jsonb, text, text, text, timestamptz
) to authenticated;

create or replace function public.task_chains_ensure(
  p_nonprofit_id text,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  -- sourced-triggers:begin (events.ts SOURCED_TRIGGERS)
  v_sourced constant text[] := array[
    'gift.received',
    'team.member_joined',
    'event.rsvp_received',
    'fund.restriction_expiring',
    'grant.deadline_approaching',
    'grant.report_due',
    'event.ended'
  ];
  -- sourced-triggers:end
  -- schedule-words:begin (schedule.ts TEMPLATE_SCHEDULE_CRON)
  v_words constant text[] := array['daily', 'weekly', 'monthly'];
  -- schedule-words:end
  v_minute timestamptz := date_trunc('minute', now());
  v_schedule_at timestamptz;
  v_watch_at timestamptz;
  v_iso text;
  v_actor uuid;
  v_scheduled boolean;
  v_listening boolean;
  v_changed timestamptz;
  v_cursor bigint;
  v_rows integer;
  v_try integer;
  v_schedule text := 'none';
  v_watch text := 'none';
begin
  if p_nonprofit_id is null or p_nonprofit_id = '' then
    return jsonb_build_object('skipped', 'no_org');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('task_chains:' || p_nonprofit_id, 0));

  if _internal.org_flag_disabled_by_kill_switch(p_nonprofit_id, 'widgets') then
    return jsonb_build_object('skipped', 'flag_off');
  end if;

  -- The person a chain runs for: the oldest live install's adder, else its installer.
  select
    (array_agg(coalesce(i.added_by, i.installed_by) order by i.created_at, i.id))[1],
    coalesce(bool_or(
      i.schedule is not null
      or (t.descriptor -> 'trigger' ->> 'schedule') is not null
      or t.schedule = any (v_words)
    ), false),
    coalesce(bool_or(
      coalesce(
        t.descriptor -> 'trigger' ->> 'event',
        case when t.schedule = 'on_event' then t.schedule_event end
      ) = any (v_sourced)
    ), false),
    max(i.updated_at)
  into v_actor, v_scheduled, v_listening, v_changed
  from public.task_installs i
  join public.task_templates t on t.id = i.template_id
  where i.nonprofit_id = p_nonprofit_id
    and i.enabled
    and i.retired_at is null
    and i.deleted_at is null
    and coalesce(i.added_by, i.installed_by) is not null
    and t.kind = 'task'
    and t.deleted_at is null;

  if v_actor is null then
    return jsonb_build_object('skipped', 'no_live_install');
  end if;

  if v_scheduled then
    if exists (
      select 1 from public.phil_jobs j
      where j.nonprofit_id = p_nonprofit_id
        and j.job_type = 'task_schedule'
        and j.status in ('pending', 'processing')
    ) then
      v_schedule := 'running';
    elsif not p_force and exists (
      select 1 from (
        select j.status, j.result, j.finished_at from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_schedule'
        order by j.created_at desc limit 1
      ) last
      where last.status = 'completed'
        and last.result ? 'stopped'
        and last.finished_at > now() - interval '1 hour'
        and v_changed <= last.finished_at
    ) then
      v_schedule := 'damped';
    else
      v_schedule := 'blocked';
      for v_try in 1..5 loop
        v_schedule_at := v_minute + make_interval(mins => v_try);
        v_iso := to_char(v_schedule_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"');
        insert into public.phil_jobs
          (nonprofit_id, user_id, job_type, status, lane, payload, idempotency_key, run_after)
        values (
          p_nonprofit_id, v_actor, 'task_schedule', 'pending', 'worker',
          jsonb_build_object('fireAt', v_iso, 'seededBy', 'task_chains_ensure'),
          'schedule:' || v_iso, v_schedule_at
        )
        on conflict (nonprofit_id, job_type, idempotency_key)
          where idempotency_key is not null do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
          v_schedule := 'seeded';
          exit;
        end if;
      end loop;
    end if;
  end if;

  if v_listening then
    if exists (
      select 1 from public.phil_jobs j
      where j.nonprofit_id = p_nonprofit_id
        and j.job_type = 'task_event_watch'
        and j.status in ('pending', 'processing')
    ) then
      v_watch := 'running';
    elsif not p_force and exists (
      select 1 from (
        select j.status, j.result, j.finished_at from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_event_watch'
        order by j.created_at desc limit 1
      ) last
      where last.status = 'completed'
        and last.result ? 'stopped'
        and last.finished_at > now() - interval '1 hour'
        and v_changed <= last.finished_at
    ) then
      v_watch := 'damped';
    else
      select max(c) into v_cursor
      from (
        select coalesce(
          case when (j.result ->> 'cursor') ~ '^\d{1,15}$' then (j.result ->> 'cursor')::bigint end,
          case when (j.payload ->> 'afterClock') ~ '^\d{1,15}$'
            then (j.payload ->> 'afterClock')::bigint end
        ) as c
        from public.phil_jobs j
        where j.nonprofit_id = p_nonprofit_id and j.job_type = 'task_event_watch'
        order by j.run_after desc
        limit 10
      ) recent;
      if v_cursor is null then
        select c.clock into v_cursor from audit.org_clocks c where c.nonprofit_id = p_nonprofit_id;
      end if;
      v_watch := 'blocked';
      for v_try in 1..5 loop
        v_watch_at := to_timestamp(floor(extract(epoch from v_minute) / 120) * 120 + 120 * v_try);
        v_iso := to_char(v_watch_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"');
        insert into public.phil_jobs
          (nonprofit_id, user_id, job_type, status, lane, payload, idempotency_key, run_after)
        values (
          p_nonprofit_id, v_actor, 'task_event_watch', 'pending', 'worker',
          jsonb_build_object(
            'fireAt', v_iso,
            'afterClock', coalesce(v_cursor, 0),
            'seededBy', 'task_chains_ensure'
          ),
          'watch:' || v_iso, v_watch_at
        )
        on conflict (nonprofit_id, job_type, idempotency_key)
          where idempotency_key is not null do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
          v_watch := 'seeded';
          exit;
        end if;
      end loop;
    end if;
  end if;

  return jsonb_build_object('schedule', v_schedule, 'watch', v_watch);
end;
$fn$;

comment on function public.task_chains_ensure(text, boolean) is
  'RV3: start an org''s task_schedule and task_event_watch chains when a live install needs one and none is pending or processing. Default-on unless widgets has a live enabled=false kill-switch row.';

revoke all on function public.task_chains_ensure(text, boolean) from public, anon, authenticated;
grant execute on function public.task_chains_ensure(text, boolean) to service_role;

do $$
declare
  v_fn text;
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(v_role, '_internal.org_flag_disabled_by_kill_switch(text, text)', 'EXECUTE') then
      raise exception 'enable_rollout_flags_default_on: % holds EXECUTE on _internal.org_flag_disabled_by_kill_switch', v_role;
    end if;
  end loop;

  foreach v_fn in array array[
    'public.save_custom_view_widget(text, jsonb, text, uuid, text, text, text, timestamptz)',
    'public.create_reviewed_widget_template(text, jsonb, text, text, text, timestamptz)'
  ] loop
    foreach v_role in array array['anon', 'service_role'] loop
      if has_function_privilege(v_role, v_fn, 'EXECUTE') then
        raise exception 'enable_rollout_flags_default_on: % holds EXECUTE on %', v_role, v_fn;
      end if;
    end loop;
    if not has_function_privilege('authenticated', v_fn, 'EXECUTE') then
      raise exception 'enable_rollout_flags_default_on: authenticated lost EXECUTE on %', v_fn;
    end if;
  end loop;

  foreach v_role in array array['anon', 'authenticated'] loop
    if has_function_privilege(v_role, 'public.task_chains_ensure(text, boolean)', 'EXECUTE') then
      raise exception 'enable_rollout_flags_default_on: % holds EXECUTE on public.task_chains_ensure', v_role;
    end if;
  end loop;
  if not has_function_privilege('service_role', 'public.task_chains_ensure(text, boolean)', 'EXECUTE') then
    raise exception 'enable_rollout_flags_default_on: service_role lost EXECUTE on public.task_chains_ensure';
  end if;

  foreach v_fn in array array[
    '_internal.org_flag_disabled_by_kill_switch(text, text)',
    'public.save_custom_view_widget(text, jsonb, text, uuid, text, text, text, timestamptz)',
    'public.create_reviewed_widget_template(text, jsonb, text, text, text, timestamptz)',
    'public.task_chains_ensure(text, boolean)'
  ] loop
    if exists (
      select 1
        from pg_proc p
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where p.oid = v_fn::regprocedure
         and a.grantee = 0
    ) then
      raise exception 'enable_rollout_flags_default_on: PUBLIC holds privilege on %', v_fn;
    end if;
  end loop;
end;
$$;
