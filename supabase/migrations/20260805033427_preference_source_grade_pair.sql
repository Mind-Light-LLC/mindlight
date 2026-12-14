-- 20260805033427_preference_source_grade_pair.sql
--
-- Allocated by: npm run migrations:new -- preference_source_grade_pair
--
-- Make grade-mined preference pairs representable honestly, and make the miner
-- that writes them idempotent. Two changes, both additive in effect.
--
-- 1. WIDEN the source CHECK to admit 'grade_pair'.
--    phil_preferences.source is currently constrained to
--    ('human_edit','retry_rewind','critic_pick_of_N','seed'). The online grader
--    is a new signal and none of those describe it. The existing governance pass
--    works around the same gap by writing 'critic_pick_of_N' and recording the
--    true source in metadata, which its own header calls out as a workaround
--    because that pass adds no migration. Repeating the workaround would leave
--    two distinct signals sharing one label, and a corpus whose provenance
--    cannot be recovered by query is one nobody can trust or subset later.
--    Widening a CHECK cannot invalidate an existing row, so this is safe to
--    apply ahead of the code that uses it.
--
-- 2. ADD an idempotency index keyed on context, not on assistant_run_id.
--    The existing unique index is
--      (assistant_run_id, md5(chosen), md5(rejected))
--    and EVERY grade-mined row carries assistant_run_id = NULL, because all 147
--    rows in phil_online_grades have that column null and link their turn
--    through turn_id instead. Postgres treats NULLs as distinct in a unique
--    index, so that index cannot dedupe these rows at all and repeat runs would
--    silently accumulate duplicates. context_hash is NOT NULL on this table, so
--    keying on it makes the new pass a genuine no-op on re-run.
--
-- No column is dropped, no data is rewritten, no policy changes.

alter table public.phil_preferences
  drop constraint if exists phil_preferences_source_check;

alter table public.phil_preferences
  add constraint phil_preferences_source_check
  check (source = any (array[
    'human_edit'::text,
    'retry_rewind'::text,
    'critic_pick_of_N'::text,
    'seed'::text,
    'grade_pair'::text
  ]));

create unique index if not exists phil_preferences_context_pair_uidx
  on public.phil_preferences (context_hash, md5(chosen), md5(rejected));

comment on index public.phil_preferences_context_pair_uidx is
  'Idempotency for miners whose rows carry no assistant_run_id. The grade_pair pass links turns via phil_online_grades.turn_id and leaves assistant_run_id null, so the older (assistant_run_id, md5(chosen), md5(rejected)) index cannot dedupe it: NULLs compare distinct in a unique index.';
