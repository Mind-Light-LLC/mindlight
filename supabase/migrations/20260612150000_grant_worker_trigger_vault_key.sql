-- Security deep dive 2026-06-12, EDGE-4: the grant-worker Edge function is being
-- gated to service-role callers only (requireServiceRole). Its only invoker is the
-- on_grant_sync_queue_insert trigger via public.trigger_grant_worker(), which today
-- sends `Authorization: Bearer <current_setting('request.jwt.claim.role')>` -- the
-- role NAME string, not the service-role key. That bearer would be rejected by the
-- new gate, stalling grant queue processing.
--
-- Fix: recreate the trigger to read the service_role_key (and supabase_url) from the
-- vault, matching the pattern the alert-dispatcher donation trigger and the
-- verification/outbox cron jobs already use. The dispatch is wrapped so a failed
-- post never blocks the queue insert, and search_path is pinned.
--
-- DEPLOY DEPENDENCY: this (and the grant-worker gate) require the vault
-- `service_role_key` secret to equal the Edge `SUPABASE_SERVICE_ROLE_KEY`. Apply in
-- lockstep with the vault.update_secret / key-rotation step.

CREATE OR REPLACE FUNCTION public.trigger_grant_worker()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'supabase_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';

  IF v_url IS NULL OR v_key IS NULL THEN
    RETURN NEW;
  END IF;

  BEGIN
    PERFORM net.http_post(
      url := v_url || '/functions/v1/grant-worker',
      headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
      body := '{"action": "process-next"}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'grant worker dispatch failed: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;
