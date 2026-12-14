-- 20260805031100_campaign_program_link_consolidate.sql
--
-- One relationship, one column. Converge on `program_id`.
--
-- `campaigns` carries BOTH `program_id` and `linked_program_id` for the same
-- fact. That is why `getCampaignLinkedProgramId()` exists in the client at all:
-- it probes several shapes because no single one is trustworthy. Two columns for
-- one relationship guarantee they eventually disagree, and then nothing can say
-- which is right.
--
-- Verified against prod 2026-08-04: 4 campaigns, `program_id` set on 1,
-- `linked_program_id` set on 0. So there is no conflict to resolve today, which
-- is precisely why this is cheap to do NOW rather than after they diverge.
--
-- THIS MIGRATION DOES NOT DROP `linked_program_id`. Dropping it is destructive
-- and would break any reader still probing it, including the client helper above.
-- The safe order is:
--   1. this migration: converge the data, document the winner   <- here
--   2. a code change: read `program_id` only, retire the helper
--   3. a later migration: drop `linked_program_id`, once nothing reads it
-- Collapsing those into one step is how a column gets dropped out from under a
-- deployed bundle that still selects it.

-- Converge: `program_id` wins, `linked_program_id` fills only the gaps.
update public.campaigns
set program_id = linked_program_id
where program_id is null
  and linked_program_id is not null;

-- Keep them from diverging again while both exist. A row where the two disagree
-- is the state that makes the client helper's answer arbitrary.
alter table public.campaigns
  drop constraint if exists campaigns_program_link_agrees;

alter table public.campaigns
  add constraint campaigns_program_link_agrees check (
    linked_program_id is null or program_id = linked_program_id
  ) not valid;

comment on column public.campaigns.program_id is
  'The program this campaign funds. AUTHORITATIVE. Null means not program-restricted; read `restriction` for whether that is deliberate.';

comment on column public.campaigns.linked_program_id is
  'DEPRECATED duplicate of program_id. Do not read, do not write. Scheduled for drop once no code references it.';

-- REVIEW NOTE. This must return zero rows before validating the constraint:
--
--   select id, name, program_id, linked_program_id
--   from public.campaigns
--   where linked_program_id is not null and program_id is distinct from linked_program_id;
--
-- Then: alter table public.campaigns validate constraint campaigns_program_link_agrees;
