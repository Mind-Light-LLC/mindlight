-- Close two gaps left by Phase 0 (20260817152911). Both are mine, and both were
-- found by reading the live outbox after that migration reached prod.
--
-- GAP 1: Phase 0 replaced FIVE outbox trigger bodies. There are NINE.
--
-- Its header claimed "the five audit.outbox_on_* bodies", which counted the four
-- this program added plus outbox_on_grant_decided, and never checked how many
-- already existed. Untouched, and therefore still calling the 8-argument
-- emit_event and writing a null actor_kind:
--
--   audit.outbox_on_donation_insert
--   audit.outbox_on_donation_status
--   audit.outbox_on_claim_approved
--   audit.outbox_on_work_item_executed
--
-- Live evidence: donation.created is 429 rows, every one with a null created_by
-- AND a null actor_kind, still growing today. Phase 0's acceptance criterion
-- "no row written after this lands has both a null actor and a null actor_kind"
-- was therefore FALSE for donations from the moment it shipped.
--
-- GAP 2: resolve_actor_kind matches TABLE names; emit_event passes AGGREGATE
-- types.
--
-- The function tests `p_table in ('donations', 'donation_soft_credits')` and
-- `p_table in ('grant_opportunities')`, but every outbox trigger calls it with
-- `p_aggregate_type`, which is 'donation', 'program', 'grant_application' and so
-- on. The two vocabularies never intersect, so every unattributed OUTBOX row
-- fell through to 'system:unidentified' and the named-machine path was dead on
-- that side. It worked correctly for audit_logs, which really does pass
-- TG_TABLE_NAME, which is why the bug was invisible in the Phase 0 probe.
--
-- Fix: resolve_actor_kind now recognises BOTH vocabularies. A named machine is
-- the entire point of the column; a mapping that silently never fires is worse
-- than no mapping, because the resulting 'system:unidentified' looks considered.
--
-- THE SUBJECT/ACTOR TRAP, AGAIN, ON DONATIONS
--
-- public.donations carries donor_id and profile_id. Both identify the DONOR,
-- the person the row is about, not whoever recorded it. Passing the row to
-- resolve_actor_id would attribute the bookkeeping to the donor. So the donation
-- triggers resolve from an empty object (auth.uid() only, which correctly names
-- a staffer entering a gift by hand) and otherwise land on
-- system:stripe_webhook. Same rule as nonprofit_team.profile_id.
--
-- Where the row genuinely names its actor, it is used:
--   nonprofit_claims.reviewed_by   the reviewer who approved the claim
--   phil_work_items.approved_by    the human who authorized the execution
--
-- phil_work_item.executed additionally reads as system:phil, because Phil is
-- what ran it. The authorizing human rides created_by. Both, never one.
--
-- ADDITIVE. Four function bodies replaced, one function widened. No trigger
-- dropped or rebound, no schema change, no grant change.
--
-- No explicit commit in this file.

-- ---------------------------------------------------------------------------
-- GAP 2 first: the mapping every trigger below depends on.
-- ---------------------------------------------------------------------------

create or replace function public.resolve_actor_kind(p_actor uuid, p_table text)
returns text
language sql
immutable
parallel safe
set search_path to ''
as $$
  select case
    when p_actor is not null then 'human'
    -- TABLE names, as passed by fn_audit_log / fn_audit_log_slim via
    -- TG_TABLE_NAME.
    when p_table in ('grant_opportunities') then 'system:scout'
    when p_table in ('donations', 'donation_soft_credits') then 'system:stripe_webhook'
    -- AGGREGATE types, as passed by every audit.outbox_on_* trigger via
    -- p_aggregate_type. These are a DIFFERENT vocabulary from the table names
    -- above and were missing entirely, so every unattributed outbox row read
    -- system:unidentified no matter which machine wrote it.
    when p_table in ('donation') then 'system:stripe_webhook'
    when p_table in ('phil_work_item') then 'system:phil'
    else 'system:unidentified'
  end;
$$;

comment on function public.resolve_actor_kind(uuid, text) is
  'Closed set: human, system:scout, system:stripe_webhook, system:phil, '
  'system:cron, system:unidentified, unknown_legacy. Accepts BOTH a table name '
  '(fn_audit_log passes TG_TABLE_NAME) and an aggregate type (the outbox '
  'triggers pass p_aggregate_type). Widened 20260817185642: it originally knew '
  'only table names while the outbox only ever passes aggregate types, so the '
  'named-machine path was dead on the outbox side and every row there read '
  'system:unidentified.';

-- ---------------------------------------------------------------------------
-- GAP 1: the four bodies Phase 0 never touched.
--
-- These are the LIVE definitions, captured with pg_get_functiondef and edited
-- by exactly one thing: a ninth argument on the emit_event call. Nothing else
-- differs, deliberately.
--
-- The first draft of this migration rewrote them from memory and would have
-- shipped three silent regressions: outbox_on_claim_approved emits aggregate
-- type 'nonprofit' keyed by nonprofit_id (not 'nonprofit_claim' keyed by the
-- claim id), its UPDATE guard compares old.status to the literal 'approved',
-- and outbox_on_donation_status treats 'partially_refunded' as a refund and
-- keys its payload 'id' rather than 'donation_id'. Reconstructing a live
-- function from its description is the same class of error as trusting a
-- migration file for what is deployed.
--
-- Actor choice per function:
--   donation_insert / donation_status  empty object. donations.donor_id and
--     .profile_id both name the DONOR, the subject. auth.uid() still catches a
--     staffer entering a gift by hand; a webhook lands on
--     system:stripe_webhook via the aggregate mapping above.
--   claim_approved                     reviewed_by genuinely IS the actor.
--   work_item_executed                 the authorizing human (approved_by,
--     falling back to requested_by) in created_by, while the aggregate type
--     resolves actor_kind to system:phil. BOTH, per the founder decision.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION audit.outbox_on_claim_approved()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        new.id::text,
        public.resolve_actor_id(new.reviewed_by, '{}'::jsonb));
    exception when others then
      raise warning 'outbox_on_claim_approved: emit failed for claim % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION audit.outbox_on_donation_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      new.id::text,
      public.resolve_actor_id(null, '{}'::jsonb));
  exception when others then
    raise warning 'outbox_on_donation_insert: emit failed for donation % (%); parent write preserved',
      new.id, sqlerrm;
  end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION audit.outbox_on_donation_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          new.id::text,
          public.resolve_actor_id(null, '{}'::jsonb));
      exception when others then
        raise warning 'outbox_on_donation_status: emit failed for donation % (%); parent write preserved',
          new.id, sqlerrm;
      end;
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION audit.outbox_on_work_item_executed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        new.id::text,
        public.resolve_actor_id(coalesce(new.approved_by, new.requested_by), '{}'::jsonb));
    exception when others then
      raise warning 'outbox_on_work_item_executed: emit failed for work item % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;
