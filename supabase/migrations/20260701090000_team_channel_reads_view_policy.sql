-- Team chat "Seen by" support.
--
-- team_channel_reads already exists and stores one last_read_at per user per
-- channel. The existing "Users can manage own read receipts" policy only lets a
-- user see their OWN row, which is enough for unread badges but not for showing
-- who has read the latest message. Add a SELECT policy so any member of the
-- channel's nonprofit can view every read receipt for that channel. Writes stay
-- restricted to a user's own row by the existing policy (RLS combines with OR).

CREATE POLICY "Team members can view read receipts"
  ON "public"."team_channel_reads"
  FOR SELECT
  USING (
    "channel_id" IN (
      SELECT "tc"."id"
      FROM "public"."team_channels" "tc"
      WHERE "tc"."nonprofit_id" IN (
        SELECT "nt"."nonprofit_id"
        FROM "public"."nonprofit_team" "nt"
        WHERE "nt"."profile_id" = (SELECT "auth"."uid"() AS "uid")
      )
    )
  );
