-- 20261006231417_program_surface_staged_records_notes.sql
--
-- Allocated by: npm run migrations:new -- program_surface_staged_records_notes
--
-- Two new program-surface parts: staged records and confidential notes.
--
-- Why: the surface vocabulary describes THINGS a program has, not WORK that
-- moves through named stages (case management, an event run-up, a board
-- packet), and no part can hold a note only some members may read, which
-- domestic violence case work requires. Decided 2026-10-06 (canvas "Phil
-- builds your program tools").
--
-- What changes
--   1. program_surface_records.module_type admits 'staged_records'. The row's
--      data carries the stage and a stage log; the renderer owns that shape.
--      Live on 2026-10-06 the constraint program_surface_records_module_type_check
--      covered the five original types.
--   2. program_surface_notes, a new table for confidential notes. Not in
--      program_surface_records, which is read team-wide by policy, by Phil's
--      program-health port and by the org export plan. A separate table that
--      nothing reads fails closed, and src/api/domains/programSurfaceNotes.test.ts
--      fails the build if any Edge function or the export plan names it.
--
-- Who may read a note (the SELECT policy, the one enforcement point): an
-- active member who is also the author, a leader (_internal.is_tenant_leader),
-- or the owner of the attached record (its created_by or
-- data->>'owner_profile_id'). Platform staff are deliberately not listed. The
-- service role bypasses RLS by design, so Phil's silence is by construction
-- (no port) and pinned by the test above.
--
-- Append-only from the browser: a correction is a new note, a removal sets
-- deleted_at (author or leader), no DELETE grant. Born-open ACLs make the
-- REVOKEs load-bearing. Additive only. RLS on. Every policy names its role.

begin;

-- ---------------------------------------------------------------------------
-- 1. staged_records joins the closed module set on program_surface_records
-- ---------------------------------------------------------------------------
alter table public.program_surface_records
  drop constraint if exists program_surface_records_module_type_check;
alter table public.program_surface_records
  add constraint program_surface_records_module_type_check
  check (module_type in (
    'inventory_catalog',
    'field_sites',
    'volunteer_shifts',
    'kpi_strip',
    'quick_links',
    'staged_records'
  ));

-- ---------------------------------------------------------------------------
-- 2. program_surface_notes
-- ---------------------------------------------------------------------------
create table if not exists public.program_surface_notes (
  id            uuid primary key default gen_random_uuid(),
  nonprofit_id  text not null references public.nonprofits(id) on delete cascade,
  tenant_id     text not null generated always as (nonprofit_id) stored,
  program_id    uuid not null references public.nonprofit_programs(id) on delete cascade,
  module_id     text not null,
  record_id     uuid references public.program_surface_records(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 4000),
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

comment on table public.program_surface_notes is
  'Confidential notes for a program surface, optionally attached to one surface record. Readable only by the author, org leadership, or the attached record''s owner (see the select policy). Nothing server-side reads this table; keep it that way.';

revoke all on public.program_surface_notes from anon;
revoke all on public.program_surface_notes from public;
revoke all on public.program_surface_notes from authenticated;
grant select, insert, update on public.program_surface_notes to authenticated;

create index if not exists idx_program_surface_notes_module
  on public.program_surface_notes (program_id, module_id, created_at desc)
  where deleted_at is null;
create index if not exists idx_program_surface_notes_record
  on public.program_surface_notes (record_id)
  where record_id is not null;
create index if not exists idx_program_surface_notes_nonprofit
  on public.program_surface_notes (nonprofit_id);

drop trigger if exists set_program_surface_notes_updated_at on public.program_surface_notes;
create trigger set_program_surface_notes_updated_at
  before update on public.program_surface_notes
  for each row execute function public.update_updated_at_column();

alter table public.program_surface_notes enable row level security;

drop policy if exists program_surface_notes_select_restricted on public.program_surface_notes;
create policy program_surface_notes_select_restricted
  on public.program_surface_notes for select to authenticated
  using (
    deleted_at is null
    and _internal.is_member_of_tenant(nonprofit_id)
    and (
      created_by = (select auth.uid())
      or _internal.is_tenant_leader(nonprofit_id)
      or exists (
        select 1 from public.program_surface_records r
        where r.id = program_surface_notes.record_id
          and (
            r.created_by = (select auth.uid())
            or r.data->>'owner_profile_id' = (select auth.uid())::text
          )
      )
    )
  );

drop policy if exists program_surface_notes_insert_member on public.program_surface_notes;
create policy program_surface_notes_insert_member
  on public.program_surface_notes for insert to authenticated
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.nonprofit_programs np
      where np.id = program_id and np.nonprofit_id = program_surface_notes.nonprofit_id
    )
    and (
      record_id is null
      or exists (
        select 1 from public.program_surface_records r
        where r.id = record_id
          and r.program_id = program_surface_notes.program_id
          and r.nonprofit_id = program_surface_notes.nonprofit_id
      )
    )
  );

-- UPDATE exists for the soft delete. Author or leader only.
drop policy if exists program_surface_notes_update_author_or_leader on public.program_surface_notes;
create policy program_surface_notes_update_author_or_leader
  on public.program_surface_notes for update to authenticated
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and (created_by = (select auth.uid()) or _internal.is_tenant_leader(nonprofit_id))
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and (created_by = (select auth.uid()) or _internal.is_tenant_leader(nonprofit_id))
  );

commit;
