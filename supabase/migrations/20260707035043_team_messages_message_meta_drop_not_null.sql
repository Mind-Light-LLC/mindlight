-- Team chat send fix: the deployed client sends message_meta = null for
-- messages without mentions. The NOT NULL added in 20260626210000 made every
-- such insert fail (23502), which broke sending in team chat. Relax to
-- nullable; keep DEFAULT '{}'::jsonb. Client reads go through
-- parseMessageMeta() which already treats null as {}.
-- Applied to remote 2026-07-07 via MCP (version 20260707035043).
ALTER TABLE public.team_messages ALTER COLUMN message_meta DROP NOT NULL;
