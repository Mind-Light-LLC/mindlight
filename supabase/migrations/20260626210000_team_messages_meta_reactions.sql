-- Team chat message metadata: emoji reactions, agent identity, edited flag.
-- RED TIER: apply on remote Supabase before the client writes message_meta.

ALTER TABLE public.team_messages
  ADD COLUMN IF NOT EXISTS message_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.team_messages.message_meta IS
  'Extensible metadata: reactions {emoji: [userId|agent:phil]}, agent key, edited flag.';
