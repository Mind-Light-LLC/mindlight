-- 20260911230625_phil_work_items_observed_clock.sql
--
-- Allocated by: npm run migrations:new -- phil_work_items_observed_clock
--
-- THE ORG CLOCK, cell 3 of 5 (docs/engineering/ADR_ORG_CLOCK.md, section 4.1
-- steps 3 and 4). A proposal is a claim about the organization's state as of
-- some point in its history; an approval is a decision made against some view
-- of that state. Neither said which. Now both do.
--
--   observed_clock          the organization's clock when the Phil turn that
--                           staged this proposal started reading (a lower bound
--                           on what the proposal reflects; cell 2's value,
--                           carried through the staging bridge).
--   decision_observed_clock the clock the approver's screen reflected when they
--                           decided, sent by the client that rendered the card.
--
-- What they buy: the approve handler can answer "what changed on this
-- organization after Phil proposed this" as a list of Trail events with clock
-- > observed_clock, and the card can say "n changes since Phil proposed this"
-- as org_clock_current minus observed_clock. Both are information for the
-- approver, never a refusal: nobody is refused entry, trust gates writes.
--
-- entity_version stays what it is: optimistic concurrency on this one row. The
-- clocks are about everything ELSE the approver relied on (the fund balance,
-- the open grants, the last import), which no row version can see.
--
-- ADDITIVE: two nullable columns, no backfill, no index. NULL means the row was
-- written before this existed, or the clock was unknown at the time, never
-- "nothing was observed".
--
-- No explicit commit in this file.

alter table public.phil_work_items
  add column if not exists observed_clock bigint;

alter table public.phil_work_items
  add column if not exists decision_observed_clock bigint;

comment on column public.phil_work_items.observed_clock is
  'The organization''s logical clock (audit.org_clocks) when the Phil turn that '
  'staged this proposal started reading: a lower bound on the history the '
  'proposal reflects. Events with a greater clock landed after Phil looked. '
  'NULL before 20260911230625 or when the turn had no clock.';

comment on column public.phil_work_items.decision_observed_clock is
  'The organization''s logical clock the approver''s screen reflected when they '
  'approved or executed this item, as sent by the client that rendered the card. '
  'A lower bound on what the approver saw. NULL when the client sent none.';
