-- 20261130190600_coordination_loop_bar_steps.sql
--
-- Extends the coordination proof ledger (20260914231129_coordination_loop_ledger)
-- with the five product-bar loop kinds (PRODUCT_DEFINITION.md):
--   1. donor_csv_loaded            (integration_sync_runs)
--   2. grant_award_recorded        (nonprofit_grant_applications + grant_application_milestones)
--   3. grant_application_submitted (grant_submissions backed by grant_approval_events)
--   4. phil_obligation_cited       (phil_turns with verified grant citation + obligation ask/answer)
--   5. org_record_exported         (org_archives status = ready)
--
-- Additive only: widens coordination_loops_kind_check, updates coordination_loop_receipt
-- step expectations per kind, adds one open helper and six SECURITY DEFINER trigger
-- functions, and strips PUBLIC/anon/authenticated/service_role execute on every new
-- helper and trigger function. No explicit BEGIN/COMMIT so dry-run wrappers can
-- roll back cleanly. No em dashes.

-- ---------------------------------------------------------------------------
-- 1. Widen coordination_loops.kind for the five product-bar loop kinds
-- ---------------------------------------------------------------------------

alter table public.coordination_loops
  drop constraint if exists coordination_loops_kind_check;

alter table public.coordination_loops
  add constraint coordination_loops_kind_check
  check (
    kind in (
      'volunteer_enquiry',
      'donor_csv_loaded',
      'grant_award_recorded',
      'grant_application_submitted',
      'phil_obligation_cited',
      'org_record_exported'
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Receipt completeness per loop kind
-- ---------------------------------------------------------------------------

create or replace function public.coordination_loop_receipt(p_loop_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_loop     public.coordination_loops%rowtype;
  v_role     text;
  v_door     text;
  v_caller   uuid := auth.uid();
  v_present  text[];
  v_missing  text[];
  v_all      text[];
  v_complete boolean;
begin
  select * into v_loop from public.coordination_loops where id = p_loop_id;
  if not found then
    raise exception 'No coordination loop %', p_loop_id using errcode = 'no_data_found';
  end if;

  select request_role, door into v_role, v_door from public.coordination_request_context();
  if coalesce(v_role, '') <> 'service_role'
     and not public.coordination_is_member(v_loop.nonprofit_id, v_caller) then
    raise exception 'The receipt is readable by active members of the organization.' using errcode = 'insufficient_privilege';
  end if;

  v_all := case v_loop.kind
    when 'volunteer_enquiry' then
      array['claimed', 'published', 'proposed', 'gated', 'approved', 'executed', 'recorded']
    when 'grant_application_submitted' then
      array['claimed', 'approved', 'recorded']
    else
      array['claimed', 'recorded']
  end;

  select coalesce(array_agg(distinct s.step), array[]::text[]) into v_present
    from public.coordination_loop_steps s where s.loop_id = p_loop_id;
  select coalesce(array_agg(x), array[]::text[]) into v_missing
    from unnest(v_all) x where not (x = any (v_present));
  v_complete := cardinality(v_missing) = 0 and v_loop.outcome = 'confirmed';

  return jsonb_build_object(
    'receipt_version', 1,
    'generated_at', now(),
    'generated_by', v_caller,
    'loop', jsonb_build_object(
      'id', v_loop.id, 'kind', v_loop.kind, 'status', v_loop.status, 'outcome', v_loop.outcome,
      'bypassed', v_loop.bypassed, 'platform_staff_acted', v_loop.platform_staff_acted,
      'opened_at', v_loop.opened_at, 'opened_clock', v_loop.opened_clock,
      'completed_at', v_loop.completed_at, 'completed_clock', v_loop.completed_clock,
      'proposal', jsonb_build_object('table', v_loop.proposal_table, 'id', v_loop.proposal_id)
    ),
    'organization', (
      select jsonb_build_object('id', n.id, 'name', n.name, 'ein', n.ein)
      from public.nonprofits n where n.id = v_loop.nonprofit_id
    ),
    'principal', jsonb_build_object(
      'proposer', (
        select jsonb_build_object('name', e.name, 'proposed_at', e.created_at)
        from public.volunteer_enquiries e
        where v_loop.proposal_table = 'volunteer_enquiries' and e.id::text = v_loop.proposal_id
      ),
      'decided_by', (
        select jsonb_build_object('id', p.id, 'name', p.full_name, 'decided_at', e.decided_at)
        from public.volunteer_enquiries e
        join public.profiles p on p.id = e.decided_by
        where v_loop.proposal_table = 'volunteer_enquiries' and e.id::text = v_loop.proposal_id
      ),
      'approved_by', case
        when v_loop.kind = 'grant_application_submitted' then (
          select jsonb_build_object('id', p.id, 'name', p.full_name, 'approved_at', e.created_at)
          from public.coordination_loop_steps s
          join public.grant_approval_events e on e.id::text = s.object_id
          join public.profiles p on p.id = e.actor_id
          where s.loop_id = p_loop_id and s.step = 'approved'
          order by s.recorded_at desc
          limit 1
        )
        else (
          select jsonb_build_object('id', p.id, 'name', p.full_name, 'approved_at', m.approved_at)
          from public.outbound_messages m
          join public.profiles p on p.id = m.approved_by
          where v_loop.proposal_table = 'volunteer_enquiries'
            and m.enquiry_id::text = v_loop.proposal_id
            and m.deleted_at is null
          order by m.approved_at desc nulls last
          limit 1
        )
      end
    ),
    'evidence', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'seq', s.seq, 'step', s.step,
        'object', jsonb_build_object('table', s.object_table, 'id', s.object_id),
        'principal_kind', s.principal_kind, 'actor_id', s.actor_id,
        'actor_is_platform_staff', s.actor_is_platform_staff,
        'request_role', s.request_role, 'door', s.door,
        'trail_event_id', s.trail_event_id, 'clock', s.clock,
        'recorded_at', s.recorded_at, 'detail', s.detail
      ) order by s.seq, s.recorded_at), '[]'::jsonb)
      from public.coordination_loop_steps s where s.loop_id = p_loop_id
    ),
    'policy', jsonb_build_object(
      'identity', 'JWT re-derived by the door on every transition',
      'authority', (
        select s.detail from public.coordination_loop_steps s
        where s.loop_id = p_loop_id and s.step in ('gated', 'approved')
        order by s.recorded_at desc limit 1
      ),
      'consent', (
        select jsonb_build_object('outcome', s.detail ->> 'outcome', 'message_class', s.detail ->> 'message_class',
                                  'detail', s.detail ->> 'detail')
        from public.coordination_loop_steps s
        where s.loop_id = p_loop_id and s.step = 'executed' order by s.recorded_at desc limit 1
      )
    ),
    'action', (
      select jsonb_build_object('message_id', m.id, 'kind', m.kind, 'subject', m.subject, 'status', m.status,
                                'sent_at', m.sent_at,
                                'provider_message_id', m.provenance #>> '{send,provider_message_id}')
      from public.outbound_messages m
      where v_loop.proposal_table = 'volunteer_enquiries'
        and m.enquiry_id::text = v_loop.proposal_id
        and m.deleted_at is null
      order by m.created_at desc limit 1
    ),
    'outcome', case
      when v_loop.proposal_table = 'volunteer_enquiries' then (
        select jsonb_build_object('status', e.status, 'updated_at', e.updated_at)
        from public.volunteer_enquiries e
        where e.id::text = v_loop.proposal_id
      )
      when v_loop.outcome is not null then
        jsonb_build_object('status', v_loop.outcome, 'updated_at', coalesce(v_loop.completed_at, v_loop.updated_at))
      else null
    end,
    'completeness', jsonb_build_object(
      'steps_present', to_jsonb(v_present),
      'steps_missing', to_jsonb(v_missing),
      'complete', v_complete,
      'counts_toward_gate', v_complete and not v_loop.bypassed and not v_loop.platform_staff_acted
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Shared opener for product-bar loops (idempotent, resolves step 1 claimed)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_open_bar_loop(
  p_nonprofit_id   text,
  p_kind           text,
  p_proposal_table text,
  p_proposal_id    text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop  uuid;
  v_admin record;
  v_step  uuid;
  v_clock bigint;
begin
  select l.id into v_loop
    from public.coordination_loops l
   where l.proposal_table = p_proposal_table
     and l.proposal_id = p_proposal_id;

  if v_loop is null then
    insert into public.coordination_loops (nonprofit_id, kind, proposal_table, proposal_id, status)
    values (p_nonprofit_id, p_kind, p_proposal_table, p_proposal_id, 'open')
    on conflict (proposal_table, proposal_id) do nothing
    returning id into v_loop;

    if v_loop is null then
      select l.id into v_loop
        from public.coordination_loops l
       where l.proposal_table = p_proposal_table
         and l.proposal_id = p_proposal_id;
    end if;
  end if;

  if not exists (
    select 1 from public.coordination_loop_steps s
    where s.loop_id = v_loop and s.step = 'claimed'
  ) then
    select a.id, a.user_id, a.role
      into v_admin
      from public.nonprofit_admins a
     where a.nonprofit_id = p_nonprofit_id
       and a.status = 'active'
     order by a.created_at nulls last, a.id
     limit 1;
    if found then
      v_step := public.coordination_record_step(
        v_loop,
        p_nonprofit_id,
        1::smallint,
        'claimed',
        'nonprofit_admins',
        v_admin.id::text,
        v_admin.user_id,
        false,
        jsonb_build_object('role', v_admin.role, 'resolved_at_open', true),
        true
      );
      select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
      update public.coordination_loops
         set opened_clock = coalesce(opened_clock, v_clock)
       where id = v_loop;
    end if;
  end if;

  return v_loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Bar step 1: donor_csv_loaded (integration_sync_runs)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_sync_run()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_donations int := 0;
  v_donors    int := 0;
  v_actor     uuid;
  v_loop      uuid;
  v_status    text;
  v_step      uuid;
  v_clock     bigint;
begin
  if new.status not in ('success', 'degraded') then
    return new;
  end if;

  if jsonb_typeof(new.synced_totals) = 'object' then
    if (new.synced_totals ->> 'donations') ~ '^[0-9]+$' then
      v_donations := (new.synced_totals ->> 'donations')::int;
    end if;
    if (new.synced_totals ->> 'donors') ~ '^[0-9]+$' then
      v_donors := (new.synced_totals ->> 'donors')::int;
    end if;
  end if;

  if v_donations <= 0 and v_donors <= 0 then
    return new;
  end if;

  select c.created_by into v_actor
    from public.integration_connectors c
   where c.id = new.connector_id;
  v_actor := coalesce(v_actor, auth.uid());

  v_loop := public.coordination_open_bar_loop(
    new.nonprofit_id,
    'donor_csv_loaded',
    'integration_sync_runs',
    new.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  v_step := public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    6::smallint,
    'recorded',
    'integration_sync_runs',
    new.id::text,
    v_actor,
    false,
    jsonb_build_object(
      'provider', new.provider,
      'status', new.status,
      'donors', v_donors,
      'donations', v_donations
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_sync_run_bar on public.integration_sync_runs;
create trigger coordination_on_sync_run_bar
  after insert or update of status on public.integration_sync_runs
  for each row
  when (new.status in ('success', 'degraded'))
  execute function public.coordination_on_sync_run();

-- ---------------------------------------------------------------------------
-- 5. Bar step 2: grant_award_recorded (applications + milestones)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_grant_award_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop            uuid;
  v_status          text;
  v_has_reqs        boolean;
  v_milestone_id    uuid;
  v_milestone_actor uuid;
  v_actor           uuid;
  v_step            uuid;
  v_clock           bigint;
begin
  if new.nonprofit_id is null or new.status is distinct from 'awarded' then
    return new;
  end if;

  v_loop := public.coordination_open_bar_loop(
    new.nonprofit_id,
    'grant_award_recorded',
    'nonprofit_grant_applications',
    new.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  v_has_reqs := jsonb_typeof(coalesce(new.reporting_requirements, '[]'::jsonb)) = 'array'
    and jsonb_array_length(coalesce(new.reporting_requirements, '[]'::jsonb)) > 0;

  select m.id, m.created_by
    into v_milestone_id, v_milestone_actor
    from public.grant_application_milestones m
   where m.application_id = new.id
   order by m.created_at desc, m.id desc
   limit 1;

  if not v_has_reqs and v_milestone_id is null then
    return new;
  end if;

  v_actor := coalesce(auth.uid(), v_milestone_actor, new.approved_by_user, new.assignee_id);

  v_step := public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    6::smallint,
    'recorded',
    case when v_has_reqs then 'nonprofit_grant_applications' else 'grant_application_milestones' end,
    case when v_has_reqs then new.id::text else v_milestone_id::text end,
    v_actor,
    false,
    jsonb_build_object(
      'application_id', new.id,
      'amount_awarded', new.amount_awarded,
      'has_reporting_requirements', v_has_reqs,
      'milestone_id', v_milestone_id
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_grant_award_application_bar on public.nonprofit_grant_applications;
create trigger coordination_on_grant_award_application_bar
  after insert or update of status, reporting_requirements on public.nonprofit_grant_applications
  for each row
  when (new.status = 'awarded')
  execute function public.coordination_on_grant_award_application();

create or replace function public.coordination_on_grant_award_milestone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app    record;
  v_loop   uuid;
  v_status text;
  v_actor  uuid;
  v_step   uuid;
  v_clock  bigint;
begin
  select a.id, a.nonprofit_id, a.status, a.approved_by_user, a.assignee_id
    into v_app
    from public.nonprofit_grant_applications a
   where a.id = new.application_id;

  if not found or v_app.nonprofit_id is null or v_app.status is distinct from 'awarded' then
    return new;
  end if;

  v_loop := public.coordination_open_bar_loop(
    v_app.nonprofit_id,
    'grant_award_recorded',
    'nonprofit_grant_applications',
    v_app.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  v_actor := coalesce(new.created_by, auth.uid(), v_app.approved_by_user, v_app.assignee_id);

  v_step := public.coordination_record_step(
    v_loop,
    v_app.nonprofit_id,
    6::smallint,
    'recorded',
    'grant_application_milestones',
    new.id::text,
    v_actor,
    false,
    jsonb_build_object(
      'application_id', v_app.id,
      'title', new.title,
      'due_date', new.due_date
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_grant_award_milestone_bar on public.grant_application_milestones;
create trigger coordination_on_grant_award_milestone_bar
  after insert on public.grant_application_milestones
  for each row
  execute function public.coordination_on_grant_award_milestone();

-- ---------------------------------------------------------------------------
-- 6. Bar step 3: grant_application_submitted (grant_submissions + approvals)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_grant_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_approval record;
  v_loop     uuid;
  v_status   text;
  v_step     uuid;
  v_clock    bigint;
begin
  select e.id, e.actor_id, e.reviewer_role, e.created_at
    into v_approval
    from public.grant_approval_events e
   where e.application_id = new.application_id
     and e.nonprofit_id = new.nonprofit_id
     and e.deleted_at is null
     and e.decision = 'approved'
   order by e.order_index desc, e.created_at desc, e.id desc
   limit 1;

  if not found then
    return new;
  end if;

  v_loop := public.coordination_open_bar_loop(
    new.nonprofit_id,
    'grant_application_submitted',
    'grant_submissions',
    new.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  perform public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    5::smallint,
    'approved',
    'grant_approval_events',
    v_approval.id::text,
    v_approval.actor_id,
    false,
    jsonb_build_object(
      'reviewer_role', v_approval.reviewer_role,
      'approved_at', v_approval.created_at,
      'resolved_at_open', true
    ),
    true
  );

  v_step := public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    6::smallint,
    'recorded',
    'grant_submissions',
    new.id::text,
    coalesce(new.actor_id, auth.uid()),
    false,
    jsonb_build_object(
      'application_id', new.application_id,
      'method', new.method,
      'submitted_at', new.submitted_at,
      'package_hash', new.package_hash
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_grant_submission_bar on public.grant_submissions;
create trigger coordination_on_grant_submission_bar
  after insert on public.grant_submissions
  for each row
  execute function public.coordination_on_grant_submission();

-- ---------------------------------------------------------------------------
-- 7. Bar step 4: phil_obligation_cited (phil_turns)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_phil_turn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop   uuid;
  v_status text;
  v_step   uuid;
  v_clock  bigint;
begin
  if new.status is distinct from 'completed' or coalesce(new.citation_count, 0) <= 0 then
    return new;
  end if;

  if jsonb_typeof(coalesce(new.context_citations, '[]'::jsonb)) <> 'array' then
    return new;
  end if;

  if not exists (
    select 1
    from jsonb_array_elements(
      case
        when jsonb_typeof(new.context_citations) = 'array' then new.context_citations
        else '[]'::jsonb
      end
    ) c
    where c ->> 'kind' in ('grant', 'grant_application', 'grant_allocation')
  ) then
    return new;
  end if;

  if not (
    coalesce(new.question, '') ~* '(obligation|deadline|report|due|milestone|spend[- ]?by)'
    or coalesce(new.answer, '') ~* '(obligation|deadline|report|due|milestone|spend[- ]?by)'
  ) then
    return new;
  end if;

  if not exists (select 1 from public.nonprofits n where n.id = new.nonprofit_id) then
    return new;
  end if;

  v_loop := public.coordination_open_bar_loop(
    new.nonprofit_id,
    'phil_obligation_cited',
    'phil_turns',
    new.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  v_step := public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    6::smallint,
    'recorded',
    'phil_turns',
    new.id::text,
    coalesce(new.user_id, auth.uid()),
    false,
    jsonb_build_object(
      'citation_count', new.citation_count,
      'context_digest', new.context_digest,
      'channel', new.channel
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_phil_turn_bar on public.phil_turns;
create trigger coordination_on_phil_turn_bar
  after insert on public.phil_turns
  for each row
  when (new.status = 'completed' and coalesce(new.citation_count, 0) > 0)
  execute function public.coordination_on_phil_turn();

-- ---------------------------------------------------------------------------
-- 8. Bar step 5: org_record_exported (org_archives)
-- ---------------------------------------------------------------------------

create or replace function public.coordination_on_org_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_loop   uuid;
  v_status text;
  v_step   uuid;
  v_clock  bigint;
begin
  if new.status is distinct from 'ready' then
    return new;
  end if;

  v_loop := public.coordination_open_bar_loop(
    new.nonprofit_id,
    'org_record_exported',
    'org_archives',
    new.id::text
  );

  select l.status into v_status from public.coordination_loops l where l.id = v_loop;
  if v_status <> 'open' then
    return new;
  end if;

  v_step := public.coordination_record_step(
    v_loop,
    new.nonprofit_id,
    6::smallint,
    'recorded',
    'org_archives',
    new.id::text,
    coalesce(new.created_by, auth.uid()),
    false,
    jsonb_build_object(
      'manifest_version', new.manifest_version,
      'bytes', new.bytes,
      'content_sha256', new.content_sha256
    ),
    false
  );
  select s.clock into v_clock from public.coordination_loop_steps s where s.id = v_step;
  update public.coordination_loops
     set opened_clock = coalesce(opened_clock, v_clock),
         status = 'completed',
         outcome = 'confirmed',
         completed_at = now(),
         completed_clock = v_clock
   where id = v_loop;

  return new;
end;
$$;

drop trigger if exists coordination_on_org_archive_bar on public.org_archives;
create trigger coordination_on_org_archive_bar
  after insert on public.org_archives
  for each row
  when (new.status = 'ready')
  execute function public.coordination_on_org_archive();

-- ---------------------------------------------------------------------------
-- 9. Function grants: revoke PUBLIC/anon/authenticated/service_role on helpers
--    and triggers, preserve authenticated + service_role on receipt
-- ---------------------------------------------------------------------------

revoke all on function public.coordination_open_bar_loop(text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_sync_run() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_grant_award_application() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_grant_award_milestone() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_grant_submission() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_phil_turn() from public, anon, authenticated, service_role;
revoke all on function public.coordination_on_org_archive() from public, anon, authenticated, service_role;

revoke all on function public.coordination_loop_receipt(uuid) from public, anon, authenticated, service_role;
grant execute on function public.coordination_loop_receipt(uuid) to authenticated, service_role;
