-- Global data layer: normalized interventions + demo seed for discovery map overlays.
-- Platform-scoped reference data (not org-specific); global-data Edge reads via service role.

create table if not exists public.raw_ingestions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'::uuid,
  source_id text not null,
  version text not null,
  raw_data jsonb not null,
  fetched_at timestamptz not null default now(),
  hash text not null,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists idx_raw_ingestions_hash on public.raw_ingestions(hash);
create index if not exists idx_raw_ingestions_source on public.raw_ingestions(source_id, version);

create table if not exists public.normalized_interventions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'::uuid,
  intervention_key text not null,
  source_id text not null,
  source_version text not null,
  cause_area text[] not null,
  location jsonb not null,
  cost_per_outcome numeric,
  unit text,
  outcome_metric text,
  evidence_grade text,
  scalability text,
  time_period text,
  provenance jsonb not null,
  quality_score numeric,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists idx_norm_intervention_source
  on public.normalized_interventions(intervention_key, source_id, source_version);

create index if not exists idx_norm_intervention_key on public.normalized_interventions(intervention_key);
create index if not exists idx_norm_cause on public.normalized_interventions using gin(cause_area);
create index if not exists idx_norm_location on public.normalized_interventions using gin(location);

create table if not exists public.time_series_points (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null default '00000000-0000-0000-0000-000000000001'::uuid,
  intervention_key text not null,
  year integer not null,
  value numeric not null,
  confidence jsonb,
  source_version text,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_ts_key_year on public.time_series_points(intervention_key, year);

drop trigger if exists set_raw_ingestions_updated_at on public.raw_ingestions;
create trigger set_raw_ingestions_updated_at
  before update on public.raw_ingestions
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_normalized_interventions_updated_at on public.normalized_interventions;
create trigger set_normalized_interventions_updated_at
  before update on public.normalized_interventions
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_time_series_points_updated_at on public.time_series_points;
create trigger set_time_series_points_updated_at
  before update on public.time_series_points
  for each row execute function public.update_updated_at_column();

-- Demo rows for map spike (global_health cause area, Nigeria + Kenya centroids).
insert into public.normalized_interventions (
  tenant_id,
  intervention_key,
  source_id,
  source_version,
  cause_area,
  location,
  cost_per_outcome,
  unit,
  outcome_metric,
  evidence_grade,
  time_period,
  provenance,
  quality_score,
  source_system,
  source_record_id
) values
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'itn_distribution_nigeria',
    'demo',
    '2023-spike',
    array['global_health', 'malaria'],
    '{"country":"NG","centroid":[8.6753,9.0820],"geopolitical_tags":["sahel","high_governance_risk"]}'::jsonb,
    42.3,
    '2023_PPP_USD',
    'DALYs_averted',
    'high',
    '2023',
    '{"source":"demo","note":"Weekend spike seed"}'::jsonb,
    0.92,
    'demo',
    'itn_distribution_nigeria'
  ),
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'deworming_kenya',
    'demo',
    '2023-spike',
    array['global_health'],
    '{"country":"KE","centroid":[37.9062,0.0236],"geopolitical_tags":["east_africa"]}'::jsonb,
    6.8,
    '2023_PPP_USD',
    'DALYs_averted',
    'high',
    '2023',
    '{"source":"demo","note":"Weekend spike seed"}'::jsonb,
    0.95,
    'demo',
    'deworming_kenya'
  )
on conflict (intervention_key, source_id, source_version) do nothing;

insert into public.time_series_points (
  tenant_id,
  intervention_key,
  year,
  value,
  source_version,
  source_system,
  source_record_id
)
values
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'itn_distribution_nigeria',
    2022,
    45,
    '2023-spike',
    'demo',
    'itn_distribution_nigeria_2022'
  ),
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'itn_distribution_nigeria',
    2023,
    42.3,
    '2023-spike',
    'demo',
    'itn_distribution_nigeria_2023'
  );
