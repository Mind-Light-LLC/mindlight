-- Add 'reporting' to the grant_extracted_requirements kind vocabulary.
--
-- Why this exists
--   The NOFO parser has always been an application-side reader: every kind in the
--   CHECK below describes something the org must do BEFORE it presses submit
--   (deadline, funding, eligibility, section, attachment, review_criterion). What
--   the funder requires AFTER the award, the reporting framework, had nowhere to
--   land, so a grant an org is actively operating carried no record of when its
--   progress report, financial report or closeout was due.
--
--   Measured on prod before this change: of 546 grant_opportunities rows, 124
--   carry a solicitation_parsed.post_award object, but only 3 have a non-empty
--   reporting_deadlines array and 1 a non-empty requirements array. The other 121
--   are two empty arrays. The dedicated columns are emptier still:
--   post_award_reporting 6 of 546, post_award_requirements 3 of 546,
--   reporting_deadlines 5 of 546. The surface existed; nothing filled it.
--
-- What changes
--   One CHECK constraint is widened by one value. Nothing is dropped, no column
--   is altered, no data is rewritten, and every existing row still satisfies the
--   new constraint because the old vocabulary is a strict subset of the new one.
--   This is additive and reversible.
--
-- RLS
--   Untouched. The four org-membership policies on this table are unchanged, and
--   a widened CHECK grants no new reachability: a caller who could not insert a
--   requirement row before still cannot.
--
-- Idempotency
--   Drop-then-add, so re-running is safe. Postgres has no IF NOT EXISTS for a
--   CHECK constraint, and re-adding an identical one would otherwise error.

alter table public.grant_extracted_requirements
  drop constraint if exists grant_extracted_requirements_kind_check;

alter table public.grant_extracted_requirements
  add constraint grant_extracted_requirements_kind_check
  check (kind in (
    'deadline',
    'funding',
    'eligibility',
    'section',
    'attachment',
    'review_criterion',
    'reporting'
  ));

comment on column public.grant_extracted_requirements.kind is
  'Requirement class. Application-side kinds (deadline, funding, eligibility, section, attachment, review_criterion) describe what is owed before submission; "reporting" describes what the funder requires after the award, which is the only kind whose due date can be a rule ("90 days after the budget period ends") rather than a date.';
