-- Wire the outbox event spine: emit infrastructure (WS1-b of plan
-- 2026-06-09-wire-outbox-event-spine-first).
--
-- audit.outbox_events has existed since 20260503000000 with zero writers and
-- zero consumers. This migration adds the write half the DATA_CONTRACT
-- documented as planned:
--
--   1. next_retry_at column + retry index on audit.outbox_events (claim lease
--      and backoff bookkeeping for the dispatcher).
--   2. audit.outbox_reaction_log, the per-reaction idempotency ledger. The
--      dispatcher records each reaction success here so an at-least-once
--      replay never re-runs a reaction that already succeeded.
--   3. audit.emit_event(...), the SECURITY DEFINER emit function the
--      DATA_CONTRACT promised. search_path pinned to ''.
--   4. AFTER triggers on public.donations (INSERT -> donation.created;
--      status UPDATE -> donation.refunded / donation.disputed /
--      donation.payment_failed), public.phil_work_items (transition into
--      executed -> phil_work_item.executed), and public.nonprofit_claims
--      (into approved -> nonprofit.claimed). Triggers run in the SAME
--      TRANSACTION as the parent write; that is the whole point of the
--      outbox (Edge functions speak PostgREST per-statement autocommit and
--      can never emit atomically from application code).
--   5. Locked public.* RPC wrappers for the Edge dispatcher (PostgREST only
--      exposes the public schema): emit_outbox_event, claim_outbox_events,
--      record_outbox_reaction_success, mark_outbox_delivered,
--      record_outbox_failure. EXECUTE revoked from PUBLIC / anon /
--      authenticated and granted to service_role only, applying the
--      20260527140000 anon-execute lesson at creation time.
--   6. audit.outbox_dead_letters view (security_invoker) over rows that
--      exhausted their 8 delivery attempts.
--
-- CORE SAFETY PROPERTY (mirrors enqueue_phil_knowledge_index, founder
-- confirmed 2026-06-10, spec open question 7): every trigger body wraps its
-- emit in BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE WARNING ... END, so a
-- financial or governance write is NEVER rolled back or slowed because the
-- outbox insert failed. Pathological outbox breakage degrades to missing
-- events plus pg warnings, never to blocked donations.
--
-- SCORE INTEGRITY: nothing in this file reads plan_type or any billing
-- field. Emission is tier-blind and payment-blind by construction.
--
-- ESCALATE-CLASS: new triggers on a payment table and a governance table.
-- BUILD AND VERIFY ON A BRANCH ONLY; the human gates the deploy.

-- ---------------------------------------------------------------------------
-- 1. Delivery bookkeeping: next_retry_at + retry index
-- ---------------------------------------------------------------------------

alter table audit.outbox_events
  add column if not exists next_retry_at timestamptz;

comment on column audit.outbox_events.next_retry_at is
  'NULL = due immediately. Set by claim_outbox_events at claim time (short '
  'lease so overlapping dispatcher runs cannot double-claim) and by '
  'record_outbox_failure on failure (exponential backoff computed by the '
  'dispatcher). Rows with delivery_attempts >= 8 are never claimed again '
  '(dead letter; see audit.outbox_dead_letters).';

create index if not exists outbox_events_retry_idx
  on audit.outbox_events (next_retry_at)
  where delivered_at is null;

-- ---------------------------------------------------------------------------
-- 2. Per-reaction idempotency ledger
-- ---------------------------------------------------------------------------

create table if not exists audit.outbox_reaction_log (
  event_id     uuid        not null references audit.outbox_events(id) on delete cascade,
  reaction_key text        not null,
  succeeded_at timestamptz not null default now(),
  primary key (event_id, reaction_key)
);

comment on table audit.outbox_reaction_log is
  'Per-reaction delivery ledger for the outbox dispatcher. One row = this '
  'reaction succeeded for this event. The claim RPC returns the completed '
  'set so an at-least-once replay skips reactions that already ran (e.g. '
  'never email a donor twice for one donation.created). Append-only; rows '
  'cascade away with their event.';

-- RLS: deny-by-default lock, exactly like audit.outbox_events. No policies
-- on purpose; only service_role (BYPASSRLS) reads or writes, and the audit
-- schema's default privileges already revoke anon / authenticated.
alter table audit.outbox_reaction_log enable row level security;

-- ---------------------------------------------------------------------------
-- 3. audit.emit_event(...) (the DATA_CONTRACT's planned emit function)
-- ---------------------------------------------------------------------------

create or replace function audit.emit_event(
  p_tenant_id        text,
  p_event_type       text,
  p_aggregate_type   text,
  p_aggregate_id     text,
  p_payload          jsonb,
  p_schema_version   integer default 1,
  p_source_system    text    default 'mindlight',
  p_source_record_id text    default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into audit.outbox_events
    (tenant_id, event_type, aggregate_type, aggregate_id, payload,
     schema_version, source_system, source_record_id)
  values
    (p_tenant_id,
     p_event_type,
     p_aggregate_type,
     p_aggregate_id,
     coalesce(p_payload, '{}'::jsonb),
     coalesce(p_schema_version, 1),
     coalesce(p_source_system, 'mindlight'),
     p_source_record_id)
  returning id into v_id;
  return v_id;
end;
$$;

comment on function audit.emit_event(text, text, text, text, jsonb, integer, text, text) is
  'Single sanctioned writer for audit.outbox_events. Called by the outbox '
  'triggers (same transaction as the parent write) and, via the locked '
  'public.emit_outbox_event wrapper, by service-role Edge code for events '
  'with no row to trigger on. SECURITY DEFINER with pinned search_path.';

revoke all on function audit.emit_event(text, text, text, text, jsonb, integer, text, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Trigger functions + triggers (all fail-safe, all search_path pinned)
-- ---------------------------------------------------------------------------

-- 4a. donations INSERT -> donation.created
create or replace function audit.outbox_on_donation_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform audit.emit_event(
      new.nonprofit_id,
      'donation.created',
      'donation',
      new.id::text,
      jsonb_build_object(
        'id', new.id,
        'nonprofit_id', new.nonprofit_id,
        'amount', new.amount,
        'currency', new.currency,
        'status', new.status,
        'source', new.source,
        'campaign', new.campaign,
        'is_anonymous', new.is_anonymous,
        'is_recurring', new.is_recurring,
        'profile_id', new.profile_id,
        'donor_email', new.donor_email,
        'donor_name', new.donor_name,
        'stripe_payment_intent_id', new.stripe_payment_intent_id,
        'stripe_charge_id', new.stripe_charge_id,
        'note', new.note,
        'created_at', new.created_at),
      1,
      'mindlight',
      new.id::text);
  exception when others then
    raise warning 'outbox_on_donation_insert: emit failed for donation % (%); parent write preserved',
      new.id, sqlerrm;
  end;
  return new;
end;
$$;

comment on function audit.outbox_on_donation_insert() is
  'AFTER INSERT on public.donations: emits donation.created into the outbox '
  'in the same transaction. donor_email / donor_name ride in the payload '
  'because the confirmation-email reaction needs them; the outbox is '
  'service-role locked and the analytics mirror never copies them onward. '
  'Swallows its own failure (warning only) so a donation write is never '
  'blocked by outbox trouble.';

drop trigger if exists trg_outbox_donation_created on public.donations;
create trigger trg_outbox_donation_created
  after insert on public.donations
  for each row
  execute function audit.outbox_on_donation_insert();

-- 4b. donations status UPDATE -> donation.refunded / .disputed / .payment_failed
create or replace function audit.outbox_on_donation_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
begin
  if new.status is distinct from old.status then
    v_event := case
      when new.status in ('refunded', 'partially_refunded') then 'donation.refunded'
      when new.status = 'disputed' then 'donation.disputed'
      when new.status = 'failed' then 'donation.payment_failed'
      else null
    end;
    if v_event is not null then
      begin
        perform audit.emit_event(
          new.nonprofit_id,
          v_event,
          'donation',
          new.id::text,
          jsonb_build_object(
            'id', new.id,
            'nonprofit_id', new.nonprofit_id,
            'amount', new.amount,
            'currency', new.currency,
            'status', new.status,
            'old_status', old.status,
            'source', new.source,
            'campaign', new.campaign,
            'is_anonymous', new.is_anonymous,
            'is_recurring', new.is_recurring,
            'profile_id', new.profile_id,
            'donor_email', new.donor_email,
            'donor_name', new.donor_name,
            'stripe_payment_intent_id', new.stripe_payment_intent_id,
            'stripe_charge_id', new.stripe_charge_id,
            'note', new.note,
            'created_at', new.created_at),
          1,
          'mindlight',
          new.id::text);
      exception when others then
        raise warning 'outbox_on_donation_status: emit failed for donation % (%); parent write preserved',
          new.id, sqlerrm;
      end;
    end if;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_donation_status() is
  'AFTER UPDATE on public.donations: on a status transition, emits '
  'donation.refunded (into refunded or partially_refunded), donation.disputed '
  '(into disputed), or donation.payment_failed (into failed). No-op updates '
  '(status unchanged) emit nothing. Fail-safe like the insert trigger.';

drop trigger if exists trg_outbox_donation_status on public.donations;
create trigger trg_outbox_donation_status
  after update on public.donations
  for each row
  execute function audit.outbox_on_donation_status();

-- 4c. phil_work_items transition into executed -> phil_work_item.executed
create or replace function audit.outbox_on_work_item_executed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'executed' and old.status is distinct from 'executed' then
    begin
      perform audit.emit_event(
        new.nonprofit_id,
        'phil_work_item.executed',
        'phil_work_item',
        new.id::text,
        jsonb_build_object(
          'id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'assistant_key', new.assistant_key,
          'capability_key', new.capability_key,
          'title', new.title,
          'status', new.status,
          'executed_at', new.executed_at,
          'resolution_note', new.resolution_note,
          'conversation_id', new.conversation_id,
          'task_id', new.task_id,
          'run_id', new.trace ->> 'run_id'),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_work_item_executed: emit failed for work item % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_work_item_executed() is
  'AFTER UPDATE on public.phil_work_items: emits phil_work_item.executed '
  'exactly once per transition into executed. The dispatcher''s recorder '
  'reaction turns this into a phil-outcome-recorder call (the continual '
  'loop''s missing trigger). Excludes the unbounded draft_action / trace / '
  'approval_route blobs; run_id is extracted from trace when present.';

drop trigger if exists trg_outbox_work_item_executed on public.phil_work_items;
create trigger trg_outbox_work_item_executed
  after update on public.phil_work_items
  for each row
  execute function audit.outbox_on_work_item_executed();

-- 4d. nonprofit_claims into approved -> nonprofit.claimed
create or replace function audit.outbox_on_claim_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_should boolean := false;
begin
  if tg_op = 'INSERT' then
    v_should := new.status = 'approved';
  elsif tg_op = 'UPDATE' then
    v_should := new.status = 'approved' and old.status is distinct from 'approved';
  end if;

  -- A tenantless claim (is_new_organization flow before a nonprofit row
  -- exists) cannot be scoped to a tenant_id; skip emission for those.
  if v_should and new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id,
        'nonprofit.claimed',
        'nonprofit',
        new.nonprofit_id,
        jsonb_build_object(
          'claim_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'organization_name', new.organization_name,
          'claimant_role', new.claimant_role,
          'email_domain_matches', new.email_domain_matches,
          'ein_verified', new.ein_verified,
          'reviewed_at', new.reviewed_at,
          'is_new_organization', new.is_new_organization),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_claim_approved: emit failed for claim % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_claim_approved() is
  'AFTER INSERT OR UPDATE on public.nonprofit_claims: emits nonprofit.claimed '
  'once per claim that lands in or transitions into approved, skipping '
  'tenantless claims. Payload excludes claimant_email / claimant_name / '
  'claimant_phone (PII no v1 reaction needs).';

drop trigger if exists trg_outbox_nonprofit_claimed on public.nonprofit_claims;
create trigger trg_outbox_nonprofit_claimed
  after insert or update on public.nonprofit_claims
  for each row
  execute function audit.outbox_on_claim_approved();

-- ---------------------------------------------------------------------------
-- 5. Locked public wrappers (PostgREST only exposes public; service_role only)
-- ---------------------------------------------------------------------------

create or replace function public.emit_outbox_event(
  p_tenant_id        text,
  p_event_type       text,
  p_aggregate_type   text,
  p_aggregate_id     text,
  p_payload          jsonb,
  p_schema_version   integer default 1,
  p_source_system    text    default 'mindlight',
  p_source_record_id text    default null
) returns uuid
language sql
security definer
set search_path = ''
as $$
  select audit.emit_event(
    p_tenant_id, p_event_type, p_aggregate_type, p_aggregate_id,
    p_payload, p_schema_version, p_source_system, p_source_record_id);
$$;

comment on function public.emit_outbox_event(text, text, text, text, jsonb, integer, text, text) is
  'Service-role-only RPC wrapper over audit.emit_event for Edge code that '
  'must emit an event with no row to trigger on (e.g. an unmatched Stripe '
  'payment failure). EXECUTE is revoked from anon / authenticated.';

revoke all on function public.emit_outbox_event(text, text, text, text, jsonb, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.emit_outbox_event(text, text, text, text, jsonb, integer, text, text)
  to service_role;

create or replace function public.claim_outbox_events(p_batch integer default 25)
returns table (
  id uuid,
  occurred_at timestamptz,
  tenant_id text,
  event_type text,
  aggregate_type text,
  aggregate_id text,
  schema_version integer,
  payload jsonb,
  source_system text,
  source_record_id text,
  delivery_attempts integer,
  completed_reactions text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with picked as (
    select e.id
    from audit.outbox_events e
    where e.delivered_at is null
      and e.delivery_attempts < 8
      and (e.next_retry_at is null or e.next_retry_at <= now())
    order by e.occurred_at asc
    for update skip locked
    limit greatest(coalesce(p_batch, 25), 1)
  ),
  bumped as (
    update audit.outbox_events e
    set delivery_attempts = e.delivery_attempts + 1,
        next_retry_at = now() + interval '5 minutes'
    from picked p
    where e.id = p.id
    returning e.id, e.occurred_at, e.tenant_id, e.event_type, e.aggregate_type,
      e.aggregate_id, e.schema_version, e.payload, e.source_system,
      e.source_record_id, e.delivery_attempts
  )
  select b.id, b.occurred_at, b.tenant_id, b.event_type, b.aggregate_type,
    b.aggregate_id, b.schema_version, b.payload, b.source_system,
    b.source_record_id, b.delivery_attempts,
    coalesce(
      (select array_agg(r.reaction_key order by r.reaction_key)
         from audit.outbox_reaction_log r
        where r.event_id = b.id),
      array[]::text[])
  from bumped b
  order by b.occurred_at asc;
end;
$$;

comment on function public.claim_outbox_events(integer) is
  'Dispatcher claim: locks due undelivered rows (FOR UPDATE SKIP LOCKED, '
  'oldest first, attempts < 8), bumps delivery_attempts and sets a 5 minute '
  'next_retry_at lease so the claim survives the RPC transaction (row locks '
  'do not) and overlapping cron runs cannot double-claim. Returns each row '
  'with its already-completed reactions from the ledger. Service-role only.';

revoke all on function public.claim_outbox_events(integer)
  from public, anon, authenticated;
grant execute on function public.claim_outbox_events(integer) to service_role;

create or replace function public.record_outbox_reaction_success(
  p_event_id uuid,
  p_reaction_key text
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into audit.outbox_reaction_log (event_id, reaction_key)
  values (p_event_id, p_reaction_key)
  on conflict (event_id, reaction_key) do nothing;
$$;

comment on function public.record_outbox_reaction_success(uuid, text) is
  'Marks one reaction as succeeded for one outbox event (idempotent). '
  'Service-role only.';

revoke all on function public.record_outbox_reaction_success(uuid, text)
  from public, anon, authenticated;
grant execute on function public.record_outbox_reaction_success(uuid, text) to service_role;

create or replace function public.mark_outbox_delivered(p_event_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update audit.outbox_events
  set delivered_at = now(),
      last_error = null,
      next_retry_at = null
  where id = p_event_id;
$$;

comment on function public.mark_outbox_delivered(uuid) is
  'Marks an outbox event delivered after ALL its reactions succeeded. Only '
  'the delivery-bookkeeping columns mutate; event rows are never edited '
  'otherwise. Service-role only.';

revoke all on function public.mark_outbox_delivered(uuid)
  from public, anon, authenticated;
grant execute on function public.mark_outbox_delivered(uuid) to service_role;

create or replace function public.record_outbox_failure(
  p_event_id uuid,
  p_error text,
  p_next_retry_at timestamptz
) returns void
language sql
security definer
set search_path = ''
as $$
  update audit.outbox_events
  set last_error = left(coalesce(p_error, 'unknown error'), 2000),
      next_retry_at = p_next_retry_at
  where id = p_event_id;
$$;

comment on function public.record_outbox_failure(uuid, text, timestamptz) is
  'Records a failed dispatch attempt: stores the (truncated) error and the '
  'dispatcher-computed exponential-backoff next_retry_at. delivery_attempts '
  'was already bumped at claim time. After the 8th attempt the claim RPC '
  'stops returning the row (dead letter). Service-role only.';

revoke all on function public.record_outbox_failure(uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_outbox_failure(uuid, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Dead-letter surface
-- ---------------------------------------------------------------------------

create or replace view audit.outbox_dead_letters
with (security_invoker = on) as
  select *
  from audit.outbox_events
  where delivered_at is null
    and delivery_attempts >= 8;

comment on view audit.outbox_dead_letters is
  'Outbox events that exhausted their 8 delivery attempts. Inspect with '
  'service-role SQL; requeue by resetting delivery_attempts / next_retry_at / '
  'last_error (the only sanctioned mutation beyond delivery bookkeeping). '
  'Runbook: docs/engineering/DATA_CONTRACT.md.';
