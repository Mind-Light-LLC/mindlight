-- Migration: grants program fk
-- Adds nonprofit_grants.program_id FK to nonprofit_programs (nullable, on delete set null).
-- Additive only. No backfill. No RLS policy change (all nonprofit_grants policies key only on nonprofit_id).
-- Wave 0 of the Verified Record build plan.

alter table public.nonprofit_grants
  add column if not exists program_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'nonprofit_grants_program_id_fkey'
  ) then
    alter table public.nonprofit_grants
      add constraint nonprofit_grants_program_id_fkey
      foreign key (program_id)
      references public.nonprofit_programs (id)
      on delete set null;
  end if;
end $$;

create index if not exists idx_nonprofit_grants_program
  on public.nonprofit_grants using btree (program_id)
  where program_id is not null;
