-- Widen nonprofit_member_tasks.source so donor follow-ups can actually be written.
--
-- What is broken. `createDonorFollowUp` (src/api/domains/donorActivity.ts) writes
-- `source: 'donor_followup'`, but the live CHECK admits exactly one value:
--
--   nonprofit_member_tasks_source_check  CHECK ((source = 'teammate'::text))
--
-- verified by introspecting pg_constraint on prod 2026-09-03. Every call therefore
-- fails with SQLSTATE 23514 and the donor follow-up feature has never worked, from
-- the day it shipped.
--
-- How it got here. 20260805143122_donor_interactions_and_donor_linked_tasks.sql
-- added `donor_key` and `donor_label` to this table so a task could be linked to a
-- donor, and its own header notes that the table "already carries title, body,
-- status, priority". It never widened `source`, and nothing caught it: the constraint
-- is only reachable at INSERT time, and prod holds 0 rows in this table, so no test
-- and no gate ever exercised the path.
--
-- Why widen rather than write 'teammate'. `source` is what says where a task came
-- from, and a self-assigned donor follow-up did not come from a teammate. Writing
-- 'teammate' to satisfy the constraint would make the column lie in the one place it
-- is supposed to be authoritative. `donor_key` marks the donor; `source` marks the
-- origin; they answer different questions.
--
-- Additive and non-destructive: the existing value stays legal, no row changes, no
-- policy changes. There are 0 rows to migrate.

alter table public.nonprofit_member_tasks
  drop constraint if exists nonprofit_member_tasks_source_check;

alter table public.nonprofit_member_tasks
  add constraint nonprofit_member_tasks_source_check
  check (source in ('teammate', 'donor_followup'));

comment on column public.nonprofit_member_tasks.source is
  'Where the task originated. teammate = assigned by another member through the governed assignment path; donor_followup = a self-assigned reminder created from a donor record. Widen this constraint in the same change that introduces a new origin, not afterwards.';
