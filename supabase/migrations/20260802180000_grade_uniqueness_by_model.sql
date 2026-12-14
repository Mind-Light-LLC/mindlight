-- One grade per turn PER RUBRIC PER GRADER, not per turn per rubric.
--
-- The 2026-07-31 grader-cron migration added
-- `phil_online_grades_turn_criteria_uidx` on (turn_id, criteria_hash). That was
-- wrong, and the table itself already said so: the legacy path carries
-- `uniq_phil_online_grades_run_model_rubric` on
-- (assistant_run_id, grader_model, criteria_hash). The prior art includes the
-- grader. The new index dropped it.
--
-- WHAT THAT COSTS. Whichever model grades a turn first owns that slot forever.
-- No second model can grade the same turn under the same rubric, so:
--   - a live A/B between graders is impossible, which is exactly what the
--     calibration harness exists to enable,
--   - a substitute grader used during a provider outage permanently occupies
--     the corpus, and the preferred grader can never re-score those turns.
--
-- That became concrete on 2026-08-02. Together's `thinkingmachines/Inkling`
-- endpoint began returning `Internal server error` while the same API key kept
-- working for other models. Recalibrating against the 131 human-labelled turns
-- found `meta-llama/Llama-3.3-70B-Instruct-Turbo` at kappa 0.769 with zero
-- false-fails, ahead of Inkling's 0.622. Switching to it under the old index
-- would have locked 55 turns to one grader and forfeited the comparison.
--
-- Additive in effect: no rows exist yet (phil_online_grades is empty), so this
-- widens uniqueness before there is anything to conflict with.

drop index if exists public.phil_online_grades_turn_criteria_uidx;

create unique index if not exists phil_online_grades_turn_model_criteria_uidx
  on public.phil_online_grades (turn_id, grader_model, criteria_hash)
  where turn_id is not null;

comment on index public.phil_online_grades_turn_model_criteria_uidx is
  'One grade per turn per rubric per grader. Mirrors uniq_phil_online_grades_run_model_rubric on the legacy run path, and is what makes grader A/B possible.';
