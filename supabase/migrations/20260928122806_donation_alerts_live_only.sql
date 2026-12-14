-- 20260928122806_donation_alerts_live_only.sql
--
-- Allocated by: npm run migrations:new -- donation_alerts_live_only
--
-- ============================================================================
-- Donation alerts, by SMS and in team chat, for live arrivals only (T567)
-- ============================================================================
-- WHY
--   Every inserted donation alerts people. trg_donation_sms_alert runs
--   notify_donation_received(), which posts a donation alert to
--   alert-dispatcher for each new row at a pro or verified organization (3
--   today), gated on the plan and never on where the gift came from. Every
--   donation.created event also makes the outbox reaction team_chat_activity
--   post "New $X gift" to the organization's team channel. So importing a gift
--   history, or a connected CRM's first sync, sends one SMS and one chat
--   message per historical gift. In chat it has already happened on
--   production: 207 seeded gifts posted 207 messages on 2026-07-30 and again on
--   2026-08-17 (read 2026-09-28). No text went out only because nobody at those
--   three organizations has opted in with a phone yet.
--
--   The donor thank-you email is already safe: it fires only for the two
--   Stripe checkout sources (EMAILABLE_DONATION_SOURCES in the dispatcher).
--
-- WHAT
--   1. public.donation_is_live_arrival(donations) holds the rule, once.
--   2. notify_donation_received() asks it first, and for a gift that is not a
--      live arrival sends nothing and reads no secret.
--   3. audit.outbox_on_donation_insert() asks it once, at insert, and carries
--      the answer on the donation.created payload as live_arrival. The chat
--      reaction posts only when it reads true (outbox-dispatcher reactions.ts),
--      so a delivery retried hours later reads the same answer.
--   Both trigger bodies are otherwise the live bodies, read 2026-09-28.
--
-- SAFETY
--   Neither check can stop a gift being recorded or its event being emitted:
--   each runs in its own exception block, and a failure counts as not live,
--   which sends nothing. No table, column, policy or trigger binding changes.
--   The new function is SECURITY INVOKER and only its owner may execute it.
--   Both callers are SECURITY DEFINER trigger functions owned by postgres, so
--   they need no grant.
--
-- DEPLOY ORDER
--   This migration first, then the outbox-dispatcher Edge deploy. In between,
--   chat behaves as it does today. The other order stops every donation chat
--   post, platform gifts included, until this is applied.
--
-- REVERSAL
--   Re-run notify_donation_received() from 00000000000000_baseline.sql and
--   audit.outbox_on_donation_insert() from
--   20260817185642_close_outbox_actor_gap.sql, then
--   drop function public.donation_is_live_arrival(public.donations).
--
-- No begin/commit: the runner wraps each file in its own transaction.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. The rule
--
-- A live arrival is money Mind Light has only just learned of. Alerting the
-- team is right for those, and wrong for a history someone is loading in.
--
-- A platform gift is a live arrival: Mind Light's own checkout recorded it the
-- moment Stripe confirmed it. It has no connector, one of the four sources the
-- checkout writes (stripe/donationRecording.ts through recordPaymentByKind),
-- and the Stripe payment id that only the checkout stores. The source alone is
-- not proof, because hand entry writes whatever source its caller sends.
--
-- A synced gift is a live arrival when all of these hold:
--   - it arrived in a sync run of its own connector (last_sync_run_id). Every
--     live sync stamps one; no file or CSV import does;
--   - the connector is not a file source (auth_type 'file');
--   - that run is not the connector's first sync, the backfill: another run of
--     the same connector had completed (success or degraded, never a dry run)
--     before this run started. A failed run does not end the backfill;
--   - it was received within the last 2 days: received_date, or created_at
--     when there is none, from two days before today to tomorrow, in UTC. The
--     extra day covers organizations whose clocks run ahead of UTC.
--
-- Never a live arrival: a file or CSV import, a hand-entered gift, a backfill,
-- and an old gift a later sync picked up.
-- ----------------------------------------------------------------------------
create or replace function public.donation_is_live_arrival(d public.donations)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    case
      when d.connector_id is null then
        d.source in ('stripe_checkout', 'stripe_payment_intent', 'stripe_recurring', 'process_settlement')
        and (d.stripe_payment_intent_id is not null or d.stripe_charge_id is not null)
      else (
        select c.auth_type <> 'file'
          and coalesce(d.received_date, (d.created_at at time zone 'utc')::date)
            between (now() at time zone 'utc')::date - 2 and (now() at time zone 'utc')::date + 1
          and exists (
            select 1
            from public.integration_sync_runs prior
            where prior.connector_id = c.id
              and prior.id <> run.id
              and prior.mode <> 'dry_run'
              and prior.status in ('success', 'degraded')
              and prior.finished_at <= run.started_at
          )
        from public.integration_connectors c
        join public.integration_sync_runs run
          on run.id = d.last_sync_run_id and run.connector_id = c.id
        where c.id = d.connector_id
      )
    end,
    false
  )
$$;

comment on function public.donation_is_live_arrival(public.donations) is
  'True only for money Mind Light has just learned of, the one rule behind the donation SMS alert and the team chat gift post: a platform checkout gift (no connector, a checkout source and a Stripe id), or a synced gift that arrived in a sync run of a non-file connector after its first sync completed, received in the last 2 days. Imports, hand entries, backfills and old gifts are never live. See 20260928122806_donation_alerts_live_only.sql.';

-- Born executable by PUBLIC, anon, authenticated and service_role (default
-- ACL). Nothing but the two trigger functions calls it, and they run as its
-- owner.
revoke all on function public.donation_is_live_arrival(public.donations)
  from public, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. The SMS alert: the live body, with the rule asked first
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_donation_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  np_plan TEXT;
  v_url TEXT;
  v_key TEXT;
  v_live BOOLEAN := false;
BEGIN
  -- Live arrivals only; the rule is public.donation_is_live_arrival. Asked
  -- first, so an import reads no secret. A failed check sends nothing and
  -- never blocks the gift being recorded.
  BEGIN
    v_live := public.donation_is_live_arrival(NEW);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'donation alert skipped for donation %: live-arrival check failed (%)', NEW.id, SQLERRM;
  END;
  IF v_live IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'supabase_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';
  IF v_url IS NULL OR v_key IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT plan_type INTO np_plan FROM public.nonprofits WHERE id = NEW.nonprofit_id;
  IF np_plan IN ('pro', 'verified') THEN
    BEGIN
      PERFORM net.http_post(
        url := v_url || '/functions/v1/alert-dispatcher',
        headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
        body := jsonb_build_object('action', 'donation-alert', 'nonprofitId', NEW.nonprofit_id,
          'donorName', COALESCE(NEW.donor_name, 'A supporter'), 'amount', NEW.amount)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'donation alert dispatch failed: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END; $function$;

-- ----------------------------------------------------------------------------
-- 3. donation.created: the live body, carrying the rule's answer for chat
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit.outbox_on_donation_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_live boolean := false;
begin
  -- Whether team chat may post this gift, decided once, here, by the rule the
  -- SMS alert uses. A failed check posts nothing and never stops the event:
  -- the donor email and the analytics mirror still need it.
  begin
    v_live := coalesce(public.donation_is_live_arrival(new), false);
  exception when others then
    raise warning 'outbox_on_donation_insert: live-arrival check failed for donation % (%); chat will not post it',
      new.id, sqlerrm;
  end;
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
        'created_at', new.created_at,
        'live_arrival', v_live),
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

-- Both keep the grants they had (CREATE OR REPLACE preserves them; read
-- 2026-09-28: postgres and service_role, and postgres alone). Restated so a
-- database that drifted cannot keep a browser grant through this file.
revoke all on function public.notify_donation_received() from public, anon, authenticated;
revoke all on function audit.outbox_on_donation_insert() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Checked as this file applies: no browser role may run any of the three
-- ----------------------------------------------------------------------------
do $$
declare
  v_fn regprocedure;
begin
  foreach v_fn in array array[
    'public.donation_is_live_arrival(public.donations)'::regprocedure,
    'public.notify_donation_received()'::regprocedure,
    'audit.outbox_on_donation_insert()'::regprocedure
  ] loop
    if has_function_privilege('anon', v_fn, 'EXECUTE')
       or has_function_privilege('authenticated', v_fn, 'EXECUTE') then
      raise exception '% is executable by a browser role', v_fn;
    end if;
  end loop;
  if has_function_privilege('service_role', 'public.donation_is_live_arrival(public.donations)'::regprocedure, 'EXECUTE') then
    raise exception 'public.donation_is_live_arrival is executable by service_role';
  end if;
end $$;
