-- Make the grade uniqueness index usable by ON CONFLICT.
--
-- The index was created PARTIAL (`where turn_id is not null`). Postgres will
-- only infer a partial index for ON CONFLICT when the statement repeats the
-- same predicate, and PostgREST's `on_conflict=` parameter names columns only.
-- So the upsert could never match it:
--
--   grade write failed: there is no unique or exclusion constraint matching
--   the ON CONFLICT specification
--
-- Observed 2026-08-02 on the first run that got all the way through: the worker
-- graded 3 turns with zero failures and then could not write any of them. The
-- predicate was inherited from the original turn_criteria index, so this was
-- latent before the grader_model rename and would have surfaced the moment any
-- grade was written.
--
-- Dropping the predicate is safe. A plain UNIQUE index treats NULLs as
-- DISTINCT, so legacy rows carrying `turn_id IS NULL` still do not collide with
-- each other; the CHECK `phil_online_grades_one_source` continues to guarantee
-- exactly one of turn_id / assistant_run_id is set.
drop index if exists public.phil_online_grades_turn_model_criteria_uidx;

create unique index if not exists phil_online_grades_turn_model_criteria_uidx
  on public.phil_online_grades (turn_id, grader_model, criteria_hash);

comment on index public.phil_online_grades_turn_model_criteria_uidx is
  'One grade per turn per rubric per grader. NOT partial: a partial index cannot be inferred by ON CONFLICT, and NULL turn_id rows stay distinct because unique indexes treat NULLs as distinct.';
