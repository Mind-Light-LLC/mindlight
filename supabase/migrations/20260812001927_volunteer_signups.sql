-- ═══════════════════════════════════════════════════════════════════════════
-- volunteer_signups: record that a person committed to a specific opportunity.
--
-- WHY. Nothing in this schema can express "I will be there on Saturday".
-- `volunteer_engagements` links a profile to a NONPROFIT, not to a shift, and
-- the string `opportunity_id` appears nowhere except `salesforce_opportunity_id`
-- and `grant_opportunity_id`, neither of which is this. So the workspace can
-- publish a shift with `volunteers_needed = 8` and there is no way for anyone to
-- take one of those eight places.
--
-- The direct consequence is that `volunteer_opportunities.volunteers_filled` can
-- never move off whatever it was created with. "3 of 8 spots left" is the signal
-- that turns browsing into attending, and it is also the one number a nonprofit
-- will keep accurate without being asked, because an unfilled shift hurts them
-- on the day. This migration is what makes it real.
--
-- INTROSPECTED BEFORE WRITING (2026-08-11), because the key types are not what
-- a reader would assume:
--   public.profiles.id                 uuid
--   public.volunteer_opportunities.id  uuid
--   public.nonprofits.id               TEXT, not uuid
--   public.volunteer_signups           did not exist
-- Getting `nonprofits.id` wrong is a foreign key that fails at apply time.
--
-- ESCALATION NOTE FOR REVIEW BEFORE THIS REACHES PRODUCTION. This table records
-- which named person is at which physical place at which time, which is personal
-- data. Per `.claude/rules/supabase.md` an RLS policy over PII wants a human
-- read before it ships. The policies below are written to fail closed and are
-- summarized here so that read is quick:
--   - a volunteer sees only their own rows
--   - organization staff see rows for their own organization only
--   - a volunteer may create a row only for themselves, and only against an
--     opportunity that is currently published
--   - nobody may delete; withdrawing sets status and keeps the record
--   - `nonprofit_id` is derived server side from the opportunity, never trusted
--     from the client, so a caller cannot file a signup into another org
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS "public"."volunteer_signups" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "opportunity_id" "uuid" NOT NULL,
  "profile_id" "uuid" NOT NULL,
  -- text, matching public.nonprofits.id. Denormalized so RLS can scope by
  -- organization without joining through volunteer_opportunities on every row.
  -- Written by trigger, not by the client. See below.
  "nonprofit_id" "text" NOT NULL,
  "status" "text" DEFAULT 'committed'::"text" NOT NULL,
  -- What the volunteer said when signing up ("I can bring a van").
  "note" "text",
  "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
  CONSTRAINT "volunteer_signups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "volunteer_signups_status_check" CHECK (
    "status" = ANY (ARRAY[
      'committed'::"text",   -- said they are coming
      'attended'::"text",    -- confirmed present, set at check in
      'no_show'::"text",     -- did not arrive
      'withdrawn'::"text"    -- cancelled by the volunteer
    ])
  )
);

-- One standing signup per person per opportunity. Withdrawing and returning
-- reuses the row rather than accumulating history, which keeps the capacity
-- count derivable by a plain count.
CREATE UNIQUE INDEX IF NOT EXISTS "volunteer_signups_one_per_person"
  ON "public"."volunteer_signups" ("opportunity_id", "profile_id");

CREATE INDEX IF NOT EXISTS "volunteer_signups_by_opportunity"
  ON "public"."volunteer_signups" ("opportunity_id");
CREATE INDEX IF NOT EXISTS "volunteer_signups_by_profile"
  ON "public"."volunteer_signups" ("profile_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "volunteer_signups_by_nonprofit"
  ON "public"."volunteer_signups" ("nonprofit_id", "created_at" DESC);

ALTER TABLE ONLY "public"."volunteer_signups"
  ADD CONSTRAINT "volunteer_signups_opportunity_id_fkey"
  FOREIGN KEY ("opportunity_id")
  REFERENCES "public"."volunteer_opportunities"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."volunteer_signups"
  ADD CONSTRAINT "volunteer_signups_profile_id_fkey"
  FOREIGN KEY ("profile_id")
  REFERENCES "public"."profiles"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "public"."volunteer_signups"
  ADD CONSTRAINT "volunteer_signups_nonprofit_id_fkey"
  FOREIGN KEY ("nonprofit_id")
  REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;

-- ── nonprofit_id is derived, never supplied ─────────────────────────────────
-- A denormalized tenant column that the client can set is a tenant boundary the
-- client can cross. This copies it from the opportunity on every write, so the
-- value in the row is always the opportunity's owner regardless of what was
-- sent.
CREATE OR REPLACE FUNCTION "public"."volunteer_signups_set_nonprofit"()
RETURNS "trigger"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET "search_path" = 'public'
AS $$
BEGIN
  SELECT "nonprofit_id" INTO NEW."nonprofit_id"
  FROM "public"."volunteer_opportunities"
  WHERE "id" = NEW."opportunity_id";

  IF NEW."nonprofit_id" IS NULL THEN
    RAISE EXCEPTION 'volunteer_signups: opportunity % has no nonprofit', NEW."opportunity_id";
  END IF;

  NEW."updated_at" := "now"();
  RETURN NEW;
END;
$$;

CREATE TRIGGER "tr_volunteer_signups_set_nonprofit"
  BEFORE INSERT OR UPDATE ON "public"."volunteer_signups"
  FOR EACH ROW EXECUTE FUNCTION "public"."volunteer_signups_set_nonprofit"();

-- ── volunteers_filled is derived, never incremented ─────────────────────────
-- Recomputed by counting rather than adjusted by a delta. A delta drifts the
-- first time a statement touches several rows or a transaction rolls back, and
-- a wrong capacity number is worse than none: it either turns people away from
-- a shift that needs them or oversubscribes one that does not.
CREATE OR REPLACE FUNCTION "public"."volunteer_signups_sync_filled"()
RETURNS "trigger"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET "search_path" = 'public'
AS $$
DECLARE
  "target" "uuid" := COALESCE(NEW."opportunity_id", OLD."opportunity_id");
BEGIN
  UPDATE "public"."volunteer_opportunities" AS "o"
  SET "volunteers_filled" = (
    SELECT count(*)
    FROM "public"."volunteer_signups" AS "s"
    WHERE "s"."opportunity_id" = "target"
      AND "s"."status" = ANY (ARRAY['committed'::"text", 'attended'::"text"])
  )
  WHERE "o"."id" = "target";

  RETURN NULL;
END;
$$;

CREATE TRIGGER "tr_volunteer_signups_sync_filled"
  AFTER INSERT OR UPDATE OR DELETE ON "public"."volunteer_signups"
  FOR EACH ROW EXECUTE FUNCTION "public"."volunteer_signups_sync_filled"();

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE "public"."volunteer_signups" ENABLE ROW LEVEL SECURITY;

-- REVOKE FIRST, AND THIS IS NOT DEFENSIVE BOILERPLATE.
--
-- Verified on the live database while writing this migration: `public` carries
-- DEFAULT PRIVILEGES from both `supabase_admin` and `postgres` granting
-- `arwdDxtm` (every privilege including TRUNCATE) to `anon`, `authenticated`
-- and `service_role` on every newly created table. A test apply of this file in
-- a rolled-back transaction confirmed it: the table came into existence with 7
-- grants to `anon` despite this migration granting anon nothing.
--
-- So every table in this database is born fully granted to anon, and RLS is the
-- only thing between anon and its contents. That is why `volunteer_opportunities`
-- shows `GRANT ALL ... TO anon`; nobody chose it. Fixing the default itself has a
-- database-wide blast radius and belongs in its own cell with a human on it.
-- What this migration can do is refuse the inheritance for its own table.
-- Both browser roles are revoked, not just anon. The first version of this
-- migration revoked anon only and the test apply then showed `authenticated`
-- holding SEVEN privileges rather than the three granted below, because the
-- same default handed it DELETE and TRUNCATE. A signed-in user holding TRUNCATE
-- on a table of who attends which shift is precisely the SEC-06 shape, and it
-- would have shipped silently.
REVOKE ALL ON TABLE "public"."volunteer_signups" FROM "anon";
REVOKE ALL ON TABLE "public"."volunteer_signups" FROM "authenticated";

-- Committing to a shift requires an account, which is also the moment the phone
-- app has a real reason to ask someone to sign in. No DELETE: withdrawing sets
-- status, so the organization keeps the record and the count stays derivable.
GRANT SELECT, INSERT, UPDATE ON TABLE "public"."volunteer_signups" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_signups" TO "service_role";

-- A volunteer reads their own rows. One policy, one verb, no FOR ALL.
CREATE POLICY "volunteer_signups_select_own"
  ON "public"."volunteer_signups"
  FOR SELECT TO "authenticated"
  USING ("profile_id" = (SELECT "auth"."uid"() AS "uid"));

-- Organization staff read signups for their own organization only.
CREATE POLICY "volunteer_signups_select_org"
  ON "public"."volunteer_signups"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nonprofit_team"."nonprofit_id"
      FROM "public"."nonprofit_team"
      WHERE "nonprofit_team"."profile_id" = (SELECT "auth"."uid"() AS "uid")
    )
  );

-- A volunteer creates a row only for themselves, and only against an
-- opportunity the organization has published. Signing up for a draft or a
-- cancelled shift is not a thing that should be possible.
CREATE POLICY "volunteer_signups_insert_own"
  ON "public"."volunteer_signups"
  FOR INSERT TO "authenticated"
  WITH CHECK (
    "profile_id" = (SELECT "auth"."uid"() AS "uid")
    AND EXISTS (
      SELECT 1 FROM "public"."volunteer_opportunities" AS "o"
      WHERE "o"."id" = "opportunity_id" AND "o"."status" = 'active'::"text"
    )
  );

-- A volunteer updates only their own row, and it stays theirs afterwards. Both
-- USING and WITH CHECK are set: USING alone would let a row be edited into
-- somebody else's name on the way out.
CREATE POLICY "volunteer_signups_update_own"
  ON "public"."volunteer_signups"
  FOR UPDATE TO "authenticated"
  USING ("profile_id" = (SELECT "auth"."uid"() AS "uid"))
  WITH CHECK ("profile_id" = (SELECT "auth"."uid"() AS "uid"));

-- Organization staff update signups for their own organization, which is how a
-- check in marks someone attended.
CREATE POLICY "volunteer_signups_update_org"
  ON "public"."volunteer_signups"
  FOR UPDATE TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nonprofit_team"."nonprofit_id"
      FROM "public"."nonprofit_team"
      WHERE "nonprofit_team"."profile_id" = (SELECT "auth"."uid"() AS "uid")
    )
  )
  WITH CHECK (
    "nonprofit_id" IN (
      SELECT "nonprofit_team"."nonprofit_id"
      FROM "public"."nonprofit_team"
      WHERE "nonprofit_team"."profile_id" = (SELECT "auth"."uid"() AS "uid")
    )
  );

-- No DELETE policy and no DELETE grant, on purpose. Withdrawing sets status to
-- 'withdrawn' and keeps the record, so an organization can still see that
-- somebody committed and pulled out, and so the capacity count has a history to
-- be recomputed from.

COMMENT ON TABLE "public"."volunteer_signups" IS
  'A person committing to one volunteer_opportunity. Created 2026-08-11. '
  'nonprofit_id is set by trigger from the opportunity and is never trusted '
  'from the client. volunteers_filled on the parent is recomputed by counting '
  'committed and attended rows, never incremented.';
