-- 20261105171028_widget_provenance.sql
-- A confirmed model proposal becomes one private template and its immutable
-- first version. Old templates retain null provenance, not invented history.
-- A program tool binds to the install, so a shared template carries no org ID.

alter table public.task_templates
  add column if not exists proposal_provider text,
  add column if not exists proposal_model_id text,
  add column if not exists proposal_prompt_sha256 text,
  add column if not exists proposal_created_at timestamptz,
  add column if not exists proposal_confirmed_by uuid,
  add column if not exists proposal_confirmed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_templates'::regclass
      and conname = 'task_templates_proposal_complete'
  ) then
    alter table public.task_templates add constraint task_templates_proposal_complete check (
      num_nonnulls(
        proposal_provider, proposal_model_id, proposal_prompt_sha256,
        proposal_created_at, proposal_confirmed_by, proposal_confirmed_at
      ) = 0
      or (
        num_nonnulls(
          proposal_provider, proposal_model_id, proposal_prompt_sha256,
          proposal_created_at, proposal_confirmed_by, proposal_confirmed_at
        ) = 6
        and proposal_provider in ('anthropic', 'openai')
        and char_length(btrim(proposal_model_id)) between 1 and 160
        and proposal_prompt_sha256 ~ '^[0-9a-f]{64}$'
      )
    );
  end if;
end $$;

create unique index if not exists nonprofit_programs_id_org_key
  on public.nonprofit_programs (id, nonprofit_id);
alter table public.task_installs add column if not exists program_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_installs'::regclass
      and conname = 'task_installs_program_org_fkey'
  ) then
    alter table public.task_installs add constraint task_installs_program_org_fkey
      foreign key (program_id, nonprofit_id)
      references public.nonprofit_programs (id, nonprofit_id)
      on delete set null (program_id);
  end if;
end $$;
grant update (program_id) on public.task_installs to authenticated;
comment on column public.task_installs.program_id is
  'The installing organization binds a program tool to its own program. Reusable templates contain no program ID.';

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
  if not exists (
    select 1 from public.org_feature_flags f
    where f.nonprofit_id = p_nonprofit_id
      and f.flag_key = 'widgets' and f.enabled and f.deleted_at is null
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
) from public, anon;
grant execute on function public.create_reviewed_widget_template(
  text, jsonb, text, text, text, timestamptz
) to authenticated;

create or replace function public.prevent_reviewed_widget_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.proposal_confirmed_at is not null and row(
    new.author_nonprofit_id, new.author_user_id, new.name, new.summary,
    new.instructions, new.allowed_actions, new.schedule, new.schedule_event,
    new.default_level, new.size_units, new.price_addon_cents,
    new.current_version, new.kind, new.descriptor,
    new.proposal_provider, new.proposal_model_id, new.proposal_prompt_sha256,
    new.proposal_created_at, new.proposal_confirmed_by, new.proposal_confirmed_at
  ) is distinct from row(
    old.author_nonprofit_id, old.author_user_id, old.name, old.summary,
    old.instructions, old.allowed_actions, old.schedule, old.schedule_event,
    old.default_level, old.size_units, old.price_addon_cents,
    old.current_version, old.kind, old.descriptor,
    old.proposal_provider, old.proposal_model_id, old.proposal_prompt_sha256,
    old.proposal_created_at, old.proposal_confirmed_by, old.proposal_confirmed_at
  ) then
    raise exception 'Confirmed widget content requires a new review'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.task_templates'::regclass
      and tgname = 'task_templates_prevent_reviewed_mutation'
  ) then
    create trigger task_templates_prevent_reviewed_mutation
      before update on public.task_templates for each row
      execute function public.prevent_reviewed_widget_mutation();
  end if;
end $$;
