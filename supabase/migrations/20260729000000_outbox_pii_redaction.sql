-- Outbox PII redaction: stop the event spine holding donor PII forever.
--
-- WHY
-- ---
-- Found while live-testing the account-erasure worker (2026-07-28). Erasure
-- nulls donations.donor_email / donor_name / message, but every donation also
-- emits a `donation.created` event whose payload carries a COPY of that PII
-- into audit.outbox_events, and nothing has ever removed it. Erasing an account
-- left the person's email and name sitting in the outbox in cleartext, which
-- makes the erasure promise false in a place nobody thinks to look. At the time
-- of writing, all 15 donation.created rows in production carry a donor email
-- and name, and all 15 were delivered weeks ago.
--
-- WHY NOT JUST STOP EMITTING IT
-- -----------------------------
-- Because the payload is the delivery mechanism: outbox-dispatcher's donor
-- confirmation reaction reads payload.donor_email to know where to send the
-- receipt (shouldSendDonorConfirmation in lib/reactions.ts). The PII is load
-- bearing right up until the event is delivered, and dead weight from the
-- instant it is. So the rule is not "never carry it", it is "carry it no longer
-- than delivery needs it".
--
-- WHAT THIS ADDS
-- --------------
--   audit.outbox_redact_payload(jsonb, text[])   pure helper, nulls the keys.
--   audit.outbox_redact_delivered_pii(interval)  the sweep: redacts delivered
--                                                events, and dead letters that
--                                                are never going to deliver.
--   audit.outbox_redact_for_user(uuid)           erasure-time targeted scrub,
--                                                for events not yet swept.
--   public.outbox_redact_for_user(uuid)          locked service-role wrapper,
--                                                so the Edge worker can call it
--                                                (PostgREST only exposes public).
--   cron 'outbox-pii-redact'                     daily sweep.
--   a one-time backfill of everything already delivered.
--
-- Redaction sets each PII key to null rather than dropping it, so the payload
-- keeps its shape for any consumer that reads it, and stamps pii_redacted_at so
-- the sweep is idempotent and the redaction is auditable.
--
-- SAFETY: additive functions plus an in-place null of four payload keys on
-- already-delivered events. No row is deleted. No non-PII field is touched.
-- Idempotent: a redacted payload carries pii_redacted_at and is skipped.

-- The PII keys the spine actually emits. Deliberately a short, reviewed list:
-- over-broad redaction would quietly break consumers that read the payload.
--   donor_email, donor_name  audit.outbox_on_donation_insert
--   note, message            donor-authored free text on the same events
CREATE OR REPLACE FUNCTION audit.outbox_pii_keys()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$ SELECT ARRAY['donor_email', 'donor_name', 'note', 'message']::text[] $$;

CREATE OR REPLACE FUNCTION audit.outbox_redact_payload(p_payload jsonb, p_keys text[])
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(
           (SELECT jsonb_object_agg(
                     kv.key,
                     CASE WHEN kv.key = ANY(p_keys) THEN 'null'::jsonb ELSE kv.value END)
              FROM jsonb_each(p_payload) kv),
           '{}'::jsonb)
         || jsonb_build_object('pii_redacted_at', to_jsonb(now()));
$$;

COMMENT ON FUNCTION audit.outbox_redact_payload(jsonb, text[]) IS
  'Nulls the named keys in an outbox payload, preserving every other key and the payload shape, and stamps pii_redacted_at.';

-- ---------------------------------------------------------------------------
-- The sweep. Delivered events no longer need their PII; dead letters are never
-- going to be delivered at all, so theirs is pure residue.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit.outbox_redact_delivered_pii(
  p_older_than interval DEFAULT interval '24 hours'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_keys  text[]  := audit.outbox_pii_keys();
  v_total integer := 0;
  v_n     integer;
BEGIN
  UPDATE audit.outbox_events e
     SET payload = audit.outbox_redact_payload(e.payload, v_keys)
   WHERE e.delivered_at IS NOT NULL
     AND e.delivered_at < now() - p_older_than
     AND e.payload ?| v_keys
     AND NOT (e.payload ? 'pii_redacted_at');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_total := v_total + v_n;

  -- Dead letters have exhausted their retries; they will never deliver, so
  -- nothing downstream still needs the PII. Age them off occurred_at.
  UPDATE audit.outbox_dead_letters d
     SET payload = audit.outbox_redact_payload(d.payload, v_keys)
   WHERE d.occurred_at < now() - p_older_than
     AND d.payload ?| v_keys
     AND NOT (d.payload ? 'pii_redacted_at');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_total := v_total + v_n;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION audit.outbox_redact_delivered_pii(interval) IS
  'Nulls donor PII in outbox payloads once delivery no longer needs it: delivered events and dead letters older than the given window. Idempotent. Run daily by the outbox-pii-redact cron.';

REVOKE ALL ON FUNCTION audit.outbox_redact_delivered_pii(interval) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Erasure-time scrub. The daily sweep eventually clears everything, but an
-- erasure must not have to wait for it, and an event still inside its delivery
-- window would otherwise survive the purge entirely.
--
-- Must run BEFORE auth.admin.deleteUser: it resolves the subject's addresses
-- from auth.users / profiles, which are gone afterwards.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit.outbox_redact_for_user(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_keys   text[]  := audit.outbox_pii_keys();
  v_emails text[];
  v_uid    text    := p_user_id::text;
  v_total  integer := 0;
  v_n      integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT array_remove(array_agg(DISTINCT lower(s.em)), NULL)
    INTO v_emails
    FROM (
      SELECT u.email::text AS em FROM auth.users u WHERE u.id = p_user_id
      UNION
      SELECT pr.email::text     FROM public.profiles pr WHERE pr.id = p_user_id
    ) s;

  v_emails := COALESCE(v_emails, ARRAY[]::text[]);

  UPDATE audit.outbox_events e
     SET payload = audit.outbox_redact_payload(e.payload, v_keys)
   WHERE e.payload ?| v_keys
     AND NOT (e.payload ? 'pii_redacted_at')
     AND (
           e.payload->>'profile_id' = v_uid
        OR e.payload->>'donor_id'   = v_uid
        OR lower(e.payload->>'donor_email') = ANY(v_emails)
     );
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_total := v_total + v_n;

  UPDATE audit.outbox_dead_letters d
     SET payload = audit.outbox_redact_payload(d.payload, v_keys)
   WHERE d.payload ?| v_keys
     AND NOT (d.payload ? 'pii_redacted_at')
     AND (
           d.payload->>'profile_id' = v_uid
        OR d.payload->>'donor_id'   = v_uid
        OR lower(d.payload->>'donor_email') = ANY(v_emails)
     );
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_total := v_total + v_n;

  RETURN v_total;
END;
$$;

COMMENT ON FUNCTION audit.outbox_redact_for_user(uuid) IS
  'Erasure-time scrub: nulls donor PII in outbox payloads belonging to one subject, matched by profile_id, donor_id, or the addresses on their auth.users / profiles rows. Must be called before auth.admin.deleteUser, while those rows still exist.';

REVOKE ALL ON FUNCTION audit.outbox_redact_for_user(uuid) FROM PUBLIC, anon, authenticated;

-- PostgREST only exposes `public`, so the Edge worker reaches the audit-schema
-- function through this locked wrapper. Same pattern as public.emit_outbox_event.
CREATE OR REPLACE FUNCTION public.outbox_redact_for_user(p_user_id uuid)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$ SELECT audit.outbox_redact_for_user(p_user_id) $$;

COMMENT ON FUNCTION public.outbox_redact_for_user(uuid) IS
  'Service-role-only wrapper over audit.outbox_redact_for_user, called by the account-erasure worker. See docs/engineering/ACCOUNT_ERASURE_SPEC.md.';

REVOKE ALL ON FUNCTION public.outbox_redact_for_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.outbox_redact_for_user(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.outbox_redact_for_user(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.outbox_redact_for_user(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- One-time backfill: everything already delivered is already past needing PII.
-- interval '0' means "no grace period" for this catch-up pass only.
-- ---------------------------------------------------------------------------
DO $outbox_pii_backfill$
DECLARE
  v_redacted integer;
BEGIN
  v_redacted := audit.outbox_redact_delivered_pii(interval '0');
  RAISE NOTICE 'outbox PII backfill: redacted % row(s).', v_redacted;
END;
$outbox_pii_backfill$;

-- ---------------------------------------------------------------------------
-- Daily sweep. Pure SQL, so unlike the dispatcher cron this needs no Edge
-- function, no vault secret and no pg_net: nothing to 404, nothing to leak.
-- ---------------------------------------------------------------------------
DO $outbox_pii_redact_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping outbox-pii-redact cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'outbox-pii-redact') THEN
    PERFORM cron.unschedule('outbox-pii-redact');
  END IF;

  PERFORM cron.schedule(
    'outbox-pii-redact',
    '20 4 * * *',
    $job$ SELECT audit.outbox_redact_delivered_pii(interval '24 hours'); $job$
  );

  RAISE NOTICE 'Scheduled outbox-pii-redact (daily 04:20 UTC).';
END;
$outbox_pii_redact_cron$;
