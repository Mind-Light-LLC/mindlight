-- 20260912234517_phil_turns_verify_stats.sql
--
-- Allocated by: npm run migrations:new -- phil_turns_verify_stats
--
-- WHAT THE VERIFIER DID TO THIS TURN. `verifyTurn` (cite-or-strip) is the last
-- thing that edits an answer before a person reads it, and until now the only
-- record of what it removed was a console line in the Edge logs, written only
-- when something was dropped, holding marker keys and a strip ratio. On
-- 2026-09-11 a production answer to a file question came back as one sentence
-- ("Both figures are drawn from Page 5 of the PDF.") with both figures gone,
-- and it took the rest of the day to establish that the verifier, not
-- retrieval, had removed them, because nothing about the turn said so.
--
-- This column records, per turn, the verifier's own accounting: sentences in
-- and kept, how many were dropped and for which reason (unresolved citation,
-- unstaged action, length bound), how many list items were admitted on a block
-- citation, the strip ratio, the marker KEYS that failed (never sentence text:
-- a dropped sentence can name a donor, its citation key cannot), and the
-- sha256 and length of the model's answer BEFORE verification (never the text).
-- With it, a rising strip rate is a query instead of an hour of source reading,
-- and a regression in the answer path can be attributed to the turn it began.
--
-- ADDITIVE: one nullable jsonb column, no backfill, no index yet (trend queries
-- scan by created_at and read the document; an expression index on
-- (verify_stats->>'stripRatio') can come when a dashboard needs it). NULL means
-- "written before this existed" or "the turn did not run the verifier"
-- (non-aware skills, provider failure before the answer), never "nothing was
-- stripped": that is stripRatio 0 inside the document.
--
-- Shape (documented at the source of truth, PhilV3VerifyStats in
-- supabase/functions/_shared/philV3/envelope.ts, mirrored in
-- src/types/philV3Envelope.ts):
--   { sentencesIn, sentencesKept, droppedUnresolved, droppedUnstagedAction,
--     droppedForLength, keptByBlockAttribution, stripRatio,
--     droppedMarkers: [{ marker, reason }], rawAnswerSha256, rawAnswerChars }
--
-- No explicit commit in this file.

alter table public.phil_turns
  add column if not exists verify_stats jsonb;

comment on column public.phil_turns.verify_stats is
  'Cite-or-strip accounting for the turn (PhilV3VerifyStats): counts, strip ratio, failed marker keys, and the sha256 + length of the pre-verification answer. Never answer text. NULL = written before this existed or the verifier did not run.';
