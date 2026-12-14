-- Door check-in share links: a nonprofit admin mints a time-boxed, revocable
-- link that opens the ticket QR scanner on any volunteer's phone WITHOUT a
-- workspace login. The link carries a high-entropy token; only its SHA-256
-- hash is stored here, so a table leak never yields a working link.
--
-- All access runs through the `event-checkin` Edge function (service role):
--   * mint / list / revoke  -> authed admin, membership enforced in-function
--   * resolve / check-in     -> public, gated ONLY by a valid unexpired token
-- Writes are therefore service-role only; the single member SELECT policy just
-- lets the owning org list its links from the workspace. Fails closed.

CREATE TABLE IF NOT EXISTS public.event_checkin_tokens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id  text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  event_id      uuid NOT NULL REFERENCES public.nonprofit_events(id) ON DELETE CASCADE,
  token_hash    text NOT NULL UNIQUE,
  label         text,
  created_by    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz,
  last_used_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_checkin_tokens_event
  ON public.event_checkin_tokens(event_id);
CREATE INDEX IF NOT EXISTS idx_event_checkin_tokens_nonprofit
  ON public.event_checkin_tokens(nonprofit_id);

ALTER TABLE public.event_checkin_tokens ENABLE ROW LEVEL SECURITY;

-- Reads for the owning org team / owner / platform admins. There is no
-- INSERT / UPDATE / DELETE policy: every write goes through the Edge function
-- with the service role, which bypasses RLS. Mirrors event_ticket_orders.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'event_checkin_tokens'
      AND policyname = 'Event teams can view check-in tokens'
  ) THEN
    CREATE POLICY "Event teams can view check-in tokens"
      ON public.event_checkin_tokens
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = event_checkin_tokens.nonprofit_id
            AND nt.profile_id = auth.uid()
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = event_checkin_tokens.nonprofit_id
            AND n.owner_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.user_type = 'platform_admin'
        )
      );
  END IF;
END $$;

COMMENT ON TABLE public.event_checkin_tokens IS
  'Time-boxed, revocable door check-in share links. Stores only the SHA-256 hash of the bearer token; accessed exclusively via the event-checkin Edge function.';
