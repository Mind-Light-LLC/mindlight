-- Affiliation challenges: the evidence store behind route 3 of the verification
-- menu ("mail a code to the organization's own published address").
--
-- WHY THIS EXISTS. Tier 0 (20260827193831 + assignProvisionalAccess) lets anyone
-- who verifies an email hold a workspace without owning the organization. That is
-- only half a product: without a route to ownership, a nonprofit can never
-- publish, invite, or be billed. The affiliation check that used to gate signup
-- was "is your email on the org's website domain", which is exactly the check a
-- Gmail-using Executive Director can never pass. Mailing a code to the address
-- the organization itself publishes is a check they CAN pass, and it proves the
-- same thing the domain check was proxying for: access to the org's own inbox.
--
-- WHAT A ROW IS. One outstanding challenge for one (org, user) pair. The code
-- itself is never stored, only its SHA-256, so a database read cannot be replayed
-- into a promotion. Bounded three ways at once, matching media_capture_links:
-- it expires, it burns attempts, and it is consumed exactly once.
--
-- WHAT IT DOES NOT DO. Holding a consumed challenge is not authority. Promotion
-- to Tier 1 is a separate write (nonprofit_admins + owner_id) performed by the
-- Edge function under the service role, and that write refuses when the
-- organization already has a different active administrator. This table is
-- evidence, not a capability.

CREATE TABLE IF NOT EXISTS public.org_affiliation_challenges (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- TEXT, not uuid: public.nonprofits.id is text on this database.
  nonprofit_id   text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Row contract (docs/engineering/DATA_CONTRACT.md). TEXT and GENERATED, following
  -- media_capture_links: the contract asks for a uuid tenant_id, but nonprofits.id
  -- is text on this database, so a uuid column here could not hold the tenant it
  -- names. Generating it from nonprofit_id satisfies the warehouse join without
  -- asserting a type the data does not have, and Postgres maintains it, so unlike
  -- an application-written denormalized column it cannot drift out of agreement
  -- with the row it summarizes.
  tenant_id      text GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- SHA-256 hex of the code. The code is shown to the recipient exactly once,
  -- in the email, and never persisted anywhere.
  code_hash      text NOT NULL,
  -- For display only: "we emailed i****@theirorg.org". Masked at write time so
  -- the full published address is not re-derivable from what the client reads.
  sent_to_masked text NOT NULL,
  -- Kept unmasked because the domain is not a secret (it is on their website)
  -- and support needs it to explain a non-delivery without a database dump.
  sent_to_domain text NOT NULL,
  attempts       integer NOT NULL DEFAULT 0,
  expires_at     timestamptz NOT NULL,
  consumed_at    timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  -- Soft delete, per the row contract. Nothing deletes challenges today; expiry
  -- and consumption already retire them, and keeping spent rows is what makes a
  -- brute-force attempt legible after the fact.
  deleted_at     timestamptz
);

-- The lookup the confirm path makes: newest live challenge for this pair.
CREATE INDEX IF NOT EXISTS org_affiliation_challenges_lookup_idx
  ON public.org_affiliation_challenges (nonprofit_id, user_id, created_at DESC);

ALTER TABLE public.org_affiliation_challenges ENABLE ROW LEVEL SECURITY;

-- THE REVOKE IS THE LOAD-BEARING LINE, not decoration.
--
-- `pg_default_acl` on this database grants arwdDxtm on every new public table to
-- `anon` and `authenticated`. A table created here is therefore BORN with SELECT,
-- INSERT, UPDATE and DELETE granted to the browser roles, and a migration that
-- says nothing about grants has silently accepted them. On THIS table that would
-- be acute: `code_hash` is the whole secret, and an UPDATE grant would let a
-- caller set their own attempts counter back to zero.
REVOKE ALL ON public.org_affiliation_challenges FROM anon, authenticated;

-- Defensive only, and deliberately unreachable today: the revoke above leaves
-- `authenticated` with no SELECT grant, and the workspace never reads this table
-- directly (both legs go through the Edge function under the service role). It is
-- written anyway because a grant and a policy fail INDEPENDENTLY. If a later
-- migration re-creates this table, or somebody re-grants SELECT out of habit,
-- this is what still stands between a signed-in stranger and another person's
-- outstanding challenge. Note it scopes to the row's own user_id, so even then it
-- would never expose a challenge minted for somebody else.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    WHERE c.relname = 'org_affiliation_challenges'
      AND p.polname = 'org_affiliation_challenges_select_own'
  ) THEN
    CREATE POLICY org_affiliation_challenges_select_own
      ON public.org_affiliation_challenges
      FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()));
  END IF;
END $$;

COMMENT ON TABLE public.org_affiliation_challenges IS
  'Route 3 of the affiliation verification menu: a one-time code mailed to the organization''s own published address. Evidence only; promotion to Tier 1 is a separate service-role write that re-checks for an existing active administrator.';
