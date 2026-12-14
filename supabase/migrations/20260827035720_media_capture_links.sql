-- 20260827035720_media_capture_links.sql
--
-- Guest capture links for the Discovery Map Media Library.
--
-- WHAT THIS IS FOR. The Media Library's "Send photos from a phone" panel today
-- carries a QR to the workspace, so it only reaches people who can SIGN IN. The
-- people who actually hold the photographs are volunteers and program staff with
-- no account. This table is what lets an organization hand one of them a link
-- without handing them a login.
--
-- IT IS AN ANONYMOUS WRITE PATH, so the token is the entire authorization
-- boundary and everything here is shaped around that one fact:
--
--   * Only the SHA-256 hash of the token is stored. A leak of this table yields
--     no working link, and the raw token is returned exactly once, at mint.
--   * Every write goes through the `media-capture` Edge function holding the
--     service role. There is NO insert, update or delete policy here, and no
--     table grant to `anon` or `authenticated` at all (see the revoke below).
--   * A link is bounded three ways at once: it expires, it can be revoked, and
--     it carries a hard upload ceiling. `claim_media_capture_upload` below
--     enforces all three in a single atomic statement, so two phones uploading
--     at the same instant cannot both pass a ceiling that only had room for one.
--
-- Additive: one new table, one new function, no change to any existing object.
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at (DATA_CONTRACT.md). `tenant_id` is generated from `nonprofit_id`
-- exactly as `public.workspace_files` does it, so the two agree by construction
-- rather than by a trigger somebody has to remember.

CREATE TABLE IF NOT EXISTS public.media_capture_links (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id  text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id     text GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- SHA-256 hex of the raw bearer token. UNIQUE so a lookup is one index probe
  -- and a duplicate mint is a database error rather than two live links sharing
  -- a secret.
  token_hash    text NOT NULL UNIQUE,
  -- What the organization calls this link, so a revoke names the right one:
  -- "Saturday build day", "Maria's phone".
  label         text,
  created_by    uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz,
  -- The ceiling and the counter are the abuse bound. A link with an unbounded
  -- ceiling is a public write endpoint, which is the thing this design refuses
  -- to be, so max_uploads is NOT NULL and constrained on both sides.
  max_uploads   integer NOT NULL DEFAULT 50 CHECK (max_uploads > 0 AND max_uploads <= 500),
  upload_count  integer NOT NULL DEFAULT 0 CHECK (upload_count >= 0),
  last_used_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);

CREATE INDEX IF NOT EXISTS idx_media_capture_links_nonprofit
  ON public.media_capture_links(nonprofit_id);

ALTER TABLE public.media_capture_links ENABLE ROW LEVEL SECURITY;

-- THE REVOKE IS THE LOAD-BEARING LINE, not decoration.
--
-- `pg_default_acl` on this database grants arwdDxtm on every new public table to
-- `anon` and `authenticated` (introspected 2026-08-26: two entries, one from
-- `postgres` and one from `supabase_admin`). A table created here is therefore
-- BORN with INSERT, UPDATE and DELETE granted to the browser roles, and a
-- migration that says nothing about grants has silently accepted them.
REVOKE ALL ON public.media_capture_links FROM anon, authenticated;

-- Reads for the owning org, and nothing else.
--
-- This policy is deliberately unreachable today: the revoke above leaves
-- `authenticated` with no SELECT grant, and the workspace lists its links
-- through the Edge function instead. It is written anyway because a grant and a
-- policy fail independently. If a future migration re-creates this table, or
-- somebody re-grants SELECT out of habit, THIS is what still stands between a
-- signed-in stranger and another organization's links. A grant with no policy
-- behind it is how a table becomes readable by accident.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'media_capture_links'
      AND policyname = 'Team can view media capture links'
  ) THEN
    CREATE POLICY "Team can view media capture links"
      ON public.media_capture_links
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = media_capture_links.nonprofit_id
            AND nt.profile_id = (SELECT auth.uid())
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = media_capture_links.nonprofit_id
            AND n.owner_id = (SELECT auth.uid())
        )
      );
  END IF;
END $$;

DROP TRIGGER IF EXISTS set_media_capture_links_updated_at ON public.media_capture_links;
CREATE TRIGGER set_media_capture_links_updated_at
  BEFORE UPDATE ON public.media_capture_links
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Claim one upload slot: validity and quota in ONE atomic statement.
-- ---------------------------------------------------------------------------
--
-- Read-then-write would be a race. Two volunteers tapping send at the same
-- moment on a link with one slot left would both read `upload_count < max` and
-- both write, and the ceiling that exists to bound abuse would be advisory. A
-- single UPDATE ... WHERE ... RETURNING takes the row lock and does the whole
-- decision under it: no matching row returned means refused, and the caller
-- cannot tell whether it was expired, revoked, exhausted or never real. That
-- indistinguishability is deliberate; a distinct message per branch would make
-- this an oracle for which tokens exist.
--
-- SECURITY INVOKER, on purpose. It is called only by the Edge function holding
-- the service role, which already has the privileges this needs, so there is
-- nothing for a definer to add except a SEC-02 surface.
CREATE OR REPLACE FUNCTION public.claim_media_capture_upload(p_token_hash text)
RETURNS TABLE (link_id uuid, org_id text, link_label text, remaining integer)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  UPDATE public.media_capture_links
     SET upload_count = upload_count + 1,
         last_used_at = now()
   WHERE token_hash = p_token_hash
     AND revoked_at IS NULL
     AND deleted_at IS NULL
     AND expires_at > now()
     AND upload_count < max_uploads
  RETURNING id, nonprofit_id, label, (max_uploads - upload_count);
$$;

-- Same reasoning as the table revoke, and MORE fragile: `pg_default_acl` grants
-- EXECUTE on every new public function to `anon` and `authenticated`, and a
-- later CREATE OR REPLACE of this function resets its ACL to that default. Any
-- migration that replaces this body must repeat these two lines.
REVOKE ALL ON FUNCTION public.claim_media_capture_upload(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_media_capture_upload(text) TO service_role;

COMMENT ON TABLE public.media_capture_links IS
  'Time-boxed, revocable, upload-capped links that let somebody with no account send photos and films into an organization''s media library. Stores only the SHA-256 hash of the bearer token; every write goes through the media-capture Edge function under the service role.';

COMMENT ON FUNCTION public.claim_media_capture_upload(text) IS
  'Validate a capture token and reserve one upload slot atomically. Returns no row when the link is unknown, expired, revoked or exhausted; the caller cannot distinguish those cases.';
