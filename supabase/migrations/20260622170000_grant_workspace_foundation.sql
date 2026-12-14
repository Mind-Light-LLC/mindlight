-- Grant workspace foundation: per-grant application sections, milestones, and
-- structured data tables. These power the PDF-first grant workspace where a
-- NOFO's questions become the application outline, each section carries its own
-- draft and owner, milestones drive the per-grant timeline and the cross-grant
-- Gantt, and data_table sections back the inline spreadsheet builder.
--
-- RLS is org-membership scoped to authenticated only, using inline nonprofit_team
-- subqueries (no SECURITY DEFINER helper in the policy body) to avoid the
-- anon-execute-grant regression. nonprofit_id is denormalized onto each table for
-- a single-hop membership check. No donor, payment, or PII data lives here.

-- ── grant_application_sections ──────────────────────────────────────────────
create table if not exists public.grant_application_sections (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  -- Row-contract tenant key: shadows nonprofit_id (text) at zero write cost, same pattern as the Mission
  -- Ledger and nonprofit_field_facts tables; becomes authoritative after the planned uuid tenant migration.
  tenant_id text not null generated always as (nonprofit_id) stored,
  order_index integer not null default 0,
  title text not null,
  question_text text,
  page_limit integer,
  char_limit integer,
  kind text not null default 'narrative'
    check (kind in ('narrative', 'financial', 'personnel', 'formatting', 'data_table', 'attachment')),
  status text not null default 'not_started'
    check (status in ('not_started', 'drafting', 'in_review', 'done')),
  assignee_id uuid,
  source_context text,
  draft_content text,
  phil_drafted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  cited_evidence jsonb not null default '[]'::jsonb,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_sections_application
  on public.grant_application_sections (application_id, order_index);
create index if not exists idx_grant_sections_assignee
  on public.grant_application_sections (nonprofit_id, assignee_id, status);

-- ── grant_milestones ────────────────────────────────────────────────────────
create table if not exists public.grant_milestones (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  title text not null,
  kind text not null default 'custom'
    check (kind in ('deadline', 'internal', 'submit', 'report', 'custom')),
  start_date date,
  due_date date,
  owner_id uuid,
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'done', 'blocked', 'cancelled')),
  order_index integer not null default 0,
  source text not null default 'manual'
    check (source in ('nofo', 'manual', 'ai')),
  source_context text,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_milestones_application
  on public.grant_milestones (application_id, order_index);
create index if not exists idx_grant_milestones_owner
  on public.grant_milestones (nonprofit_id, owner_id, due_date);

-- ── grant_data_tables ────────────────────────────────────────────────────────
create table if not exists public.grant_data_tables (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.grant_application_sections(id) on delete cascade,
  application_id uuid not null references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  title text,
  columns jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  template_key text,
  updated_by uuid,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_data_tables_section
  on public.grant_data_tables (section_id);

-- ── RLS ───────────────────────────────────────────────────────────────────────
alter table public.grant_application_sections enable row level security;
alter table public.grant_milestones enable row level security;
alter table public.grant_data_tables enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant sections" on public.grant_application_sections;
drop policy if exists "Team can insert grant sections" on public.grant_application_sections;
drop policy if exists "Team can update grant sections" on public.grant_application_sections;
drop policy if exists "Team can delete grant sections" on public.grant_application_sections;
drop policy if exists "Team can read grant milestones" on public.grant_milestones;
drop policy if exists "Team can insert grant milestones" on public.grant_milestones;
drop policy if exists "Team can update grant milestones" on public.grant_milestones;
drop policy if exists "Team can delete grant milestones" on public.grant_milestones;
drop policy if exists "Team can read grant data tables" on public.grant_data_tables;
drop policy if exists "Team can insert grant data tables" on public.grant_data_tables;
drop policy if exists "Team can update grant data tables" on public.grant_data_tables;
drop policy if exists "Team can delete grant data tables" on public.grant_data_tables;

-- grant_application_sections: org members have full access to their org's sections.
create policy "Team can read grant sections"
  on public.grant_application_sections for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant sections"
  on public.grant_application_sections for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update grant sections"
  on public.grant_application_sections for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can delete grant sections"
  on public.grant_application_sections for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- grant_milestones: org members have full access to their org's milestones.
create policy "Team can read grant milestones"
  on public.grant_milestones for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant milestones"
  on public.grant_milestones for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update grant milestones"
  on public.grant_milestones for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can delete grant milestones"
  on public.grant_milestones for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- grant_data_tables: org members have full access to their org's data tables.
create policy "Team can read grant data tables"
  on public.grant_data_tables for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant data tables"
  on public.grant_data_tables for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update grant data tables"
  on public.grant_data_tables for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can delete grant data tables"
  on public.grant_data_tables for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );

-- updated_at maintenance (reuses the shared trigger function).
drop trigger if exists set_grant_application_sections_updated_at on public.grant_application_sections;
create trigger set_grant_application_sections_updated_at
  before update on public.grant_application_sections
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_grant_milestones_updated_at on public.grant_milestones;
create trigger set_grant_milestones_updated_at
  before update on public.grant_milestones
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_grant_data_tables_updated_at on public.grant_data_tables;
create trigger set_grant_data_tables_updated_at
  before update on public.grant_data_tables
  for each row execute function public.update_updated_at_column();
