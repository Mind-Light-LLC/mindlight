-- Program surface records: the generic, per-module data backbone for the
-- declarative program surfaces (program home tools) defined in
-- nonprofit_programs.workspace_config.program_surface_v1.
--
-- Why this exists
--   Program surfaces (ProgramSurfaceV1) let a nonprofit compose a program home
--   from a closed set of modules (inventory_catalog, field_sites,
--   volunteer_shifts, kpi_strip, quick_links). Phase 1 shipped the renderer and
--   the module registry, but every stateful module ("track inbound and outbound
--   items") had nowhere to store its rows, so the modules were honest shells.
--   This migration adds the one net-new table that backs ALL stateful modules:
--   one row per user-entered record (an inventory item, a field site, a
--   volunteer shift), tagged by the module it belongs to. A single generic table
--   (rather than one table per module type) is deliberate: it means a new module
--   type is a client-side renderer plus a data shape, never a new migration, so
--   the surface system stays "generative for anything the nonprofit needs"
--   without schema churn.
--
-- What each column does
--   - nonprofit_id   Org scope. Drives RLS via nonprofit_team membership.
--   - program_id     Parent program (FK to public.nonprofit_programs, ON DELETE
--                    CASCADE) so records never outlive their program.
--   - module_id      The ProgramSurfaceModuleV1.id (a string id inside
--                    workspace_config.program_surface_v1.modules[]) this record
--                    belongs to. Rows are fetched by (program_id, module_id).
--   - module_type    Denormalized ProgramSurfaceModuleType. Lets a module read
--                    its rows without parsing workspace_config, and pins the row
--                    to the closed module set via CHECK. Extending the module set
--                    is already a migration (registry + parser + edge mirror), so
--                    the CHECK adds no new coupling.
--   - data           The record payload as jsonb. Its shape is owned by the
--                    module renderer (for inventory_catalog: name, quantity,
--                    unit, direction), validated in the client/edge layer, not by
--                    this table. Defaults to an empty object.
--   - sort_order     Manual ordering within a module (default 0).
--   - created_by     auth.uid() of the creator. Pinned to self by the insert
--                    policy so a teammate cannot forge authorship.
--   - created_at     Set on insert (UTC).
--   - updated_at     Maintained by the set_updated_at trigger below.
--
-- RLS
--   Default deny, RLS on, authenticated only, no anon grants (this table may hold
--   operational PII such as volunteer or beneficiary names, so it is never
--   publicly readable; a future public share path would need its own scoped
--   policy). All four policies scope by nonprofit_team membership, the same
--   membership check the rest of the org-scoped program surfaces use. The insert
--   policy additionally pins created_by to auth.uid() and requires the parent
--   program to belong to the same org, so a record cannot be attached to another
--   org's program. No policy body uses SECURITY DEFINER.
--
-- Trigger
--   set_program_surface_records_updated_at uses the existing
--   public.update_updated_at_column() helper (defined in the baseline,
--   00000000000000_baseline.sql), the same function the program artifacts, grant
--   applications, and Phil tables use for their updated_at maintenance.
--
-- Idempotency
--   create table / index use IF NOT EXISTS, so re-running the table and index DDL
--   is safe. Postgres has no IF NOT EXISTS for CREATE POLICY or CREATE TRIGGER,
--   so those are preceded by DROP ... IF EXISTS to keep the migration re-runnable.

create table if not exists public.program_surface_records (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  program_id uuid not null
    references public.nonprofit_programs(id) on delete cascade,
  module_id text not null,
  module_type text not null
    check (module_type in (
      'inventory_catalog',
      'field_sites',
      'volunteer_shifts',
      'kpi_strip',
      'quick_links'
    )),
  data jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_program_surface_records_module
  on public.program_surface_records (program_id, module_id, sort_order);
create index if not exists idx_program_surface_records_nonprofit
  on public.program_surface_records (nonprofit_id);

alter table public.program_surface_records enable row level security;

drop policy if exists "Team can read program surface records" on public.program_surface_records;
create policy "Team can read program surface records"
  on public.program_surface_records for select to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can create program surface records" on public.program_surface_records;
create policy "Team can create program surface records"
  on public.program_surface_records for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid())
    and program_id in (select id from public.nonprofit_programs where nonprofit_programs.nonprofit_id = program_surface_records.nonprofit_id)
  );

drop policy if exists "Team can update program surface records" on public.program_surface_records;
create policy "Team can update program surface records"
  on public.program_surface_records for update to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()))
  with check (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop policy if exists "Team can delete program surface records" on public.program_surface_records;
create policy "Team can delete program surface records"
  on public.program_surface_records for delete to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

drop trigger if exists set_program_surface_records_updated_at on public.program_surface_records;
create trigger set_program_surface_records_updated_at
  before update on public.program_surface_records
  for each row execute function public.update_updated_at_column();

-- end of migration: program_surface_records
