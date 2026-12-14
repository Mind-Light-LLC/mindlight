-- 20260803020000_drop_duplicate_indexes.sql
--
-- The two duplicate_index advisor findings from 2026-08-02. In each pair the
-- two indexes are byte identical on live (verified via pg_indexes), so one is
-- pure write amplification. The survivor is the one whose name matches its
-- definition; the dropped one's name describes an index that was never built:
--
--   idx_program_outcomes_nonprofit_period is CREATE INDEX ... ON
--     nonprofit_program_outcomes (nonprofit_id), identical to
--     idx_program_outcomes_nonprofit_id. A (nonprofit_id, period) index, if the
--     name reflected an intent, must be created deliberately with evidence.
--   idx_phil_work_items_status_created is CREATE INDEX ... ON
--     phil_work_items (nonprofit_id, status, created_at DESC), identical to
--     idx_phil_work_items_nonprofit. A global (status, created_at) index, if
--     intended, must likewise be a deliberate addition.

drop index if exists public.idx_program_outcomes_nonprofit_period;
drop index if exists public.idx_phil_work_items_status_created;
