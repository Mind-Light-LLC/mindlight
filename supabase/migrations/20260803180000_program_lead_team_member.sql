-- Program lead: the one person to talk to about a program.
--
-- `assigned_staff` (jsonb) already says WHO works on a program, but a plural
-- list cannot answer "who do I ask about this?". Routing needs a singular
-- target, so the lead is its own column rather than a convention over the
-- array (first element, etc.), which nothing could enforce.
--
-- ADDITIVE and nullable. No existing row changes, no policy changes, no data
-- moves. RLS on nonprofit_programs is unaffected: this adds a column to a table
-- whose policies are row-scoped by nonprofit_id, so a new column inherits the
-- same access without a policy edit.
--
-- ON DELETE SET NULL, matching nonprofit_locations.linked_program_id: removing
-- someone from the team must not delete the program or leave it pointing at a
-- seat that no longer exists. The program simply has no lead again.

alter table public.nonprofit_programs
  add column if not exists lead_team_member_id uuid
    references public.nonprofit_team (id) on delete set null;

comment on column public.nonprofit_programs.lead_team_member_id is
  'nonprofit_team.id of the program lead: the single point of contact for questions about this program. A member of assigned_staff by convention, though not enforced, because a lead may be named before the roster is filled in.';

-- Partial: only the rows that HAVE a lead are worth indexing, and the lookup is
-- always "which programs does this person lead?".
create index if not exists nonprofit_programs_lead_team_member_id_idx
  on public.nonprofit_programs (lead_team_member_id)
  where lead_team_member_id is not null;
