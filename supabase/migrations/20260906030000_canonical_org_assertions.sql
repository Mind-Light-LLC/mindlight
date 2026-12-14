-- 20260906030000_canonical_org_assertions.sql
--
-- WHY THIS EXISTS.
-- Replaces fragmented organizational representations with one canonical, bi-temporal,
-- provenance-bearing assertion store. Nonprofits operate under legal fiduciary obligations
-- where weights cannot be the record; every fact must carry source, observation time,
-- verification level (L0-L4), provided-vs-inferred tag, and publication state.
--
-- Exposes public_map_graph as a secure, private-by-default public projection for the
-- Discovery Map and external agent discovery, strictly filtered to published facts.

begin;

create table if not exists public.org_assertions (
  id                   uuid primary key default gen_random_uuid(),
  nonprofit_id         text not null references public.nonprofits(id) on delete cascade,
  tenant_id            text not null generated always as (nonprofit_id) stored,

  entity_domain        text not null check (entity_domain in (
                         'identity', 'programs', 'financials', 'grants', 'governance', 'knowledge'
                       )),
  entity_id            uuid,
  field_key            text not null,

  value_scalar         text,
  value_structured     jsonb not null default '{}'::jsonb,

  provided_or_inferred text not null check (provided_or_inferred in ('provided', 'inferred')),
  verification_level   text not null default 'L0' check (verification_level in ('L0', 'L1', 'L2', 'L3', 'L4')),
  confidence           numeric(4,3) not null default 1.000 check (confidence >= 0 and confidence <= 1),

  source_system        text not null default 'mindlight',
  source_record_id     text,
  document_id          uuid references public.workspace_files(id) on delete set null,
  attesting_user_id    uuid references auth.users(id) on delete set null,

  observed_at          timestamptz not null default now(),
  recorded_at          timestamptz not null default now(),
  valid_from           timestamptz not null default now(),
  valid_to             timestamptz,

  content_hash         text not null,
  superseded_by        uuid references public.org_assertions(id) on delete set null,
  supersession_reason  text check (supersession_reason is null or supersession_reason in (
                         'human_correction', 'subsequent_filing', 'bank_reconciliation', 'annual_renewal', 'dispute_resolved'
                       )),

  publication_state    text not null default 'private' check (publication_state in (
                         'private', 'consented_partner', 'public'
                       )),

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);

comment on table public.org_assertions is
  'Canonical bi-temporal assertion store for organizational operating records. Governed by deterministic survivorship and strict publication boundaries.';

-- Exactly one live winning assertion per field at any moment
create unique index if not exists uq_org_assertions_live_winner
  on public.org_assertions (nonprofit_id, entity_domain, coalesce(entity_id, '00000000-0000-0000-0000-000000000000'::uuid), field_key)
  where valid_to is null and deleted_at is null;

create index if not exists idx_org_assertions_org_domain
  on public.org_assertions (nonprofit_id, entity_domain);

create index if not exists idx_org_assertions_superseded
  on public.org_assertions (superseded_by);

create index if not exists idx_org_assertions_published
  on public.org_assertions (nonprofit_id, publication_state)
  where valid_to is null and deleted_at is null;

create index if not exists idx_org_assertions_attesting_user
  on public.org_assertions (attesting_user_id);

drop trigger if exists set_org_assertions_updated_at on public.org_assertions;
create trigger set_org_assertions_updated_at
  before update on public.org_assertions
  for each row execute function public.update_updated_at_column();

-- Born-closed privilege model
revoke all on public.org_assertions from anon;
revoke all on public.org_assertions from public;
revoke all on public.org_assertions from authenticated;
grant select, insert, update on public.org_assertions to authenticated;

alter table public.org_assertions enable row level security;

create policy org_assertions_select on public.org_assertions
  for select to authenticated
  using (
    publication_state = 'public'
    or exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = org_assertions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

create policy org_assertions_insert on public.org_assertions
  for insert to authenticated
  with check (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = org_assertions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

create policy org_assertions_update on public.org_assertions
  for update to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = org_assertions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

-- Secure Public Map Graph projection
create or replace view public.public_map_graph as
select
  a.id as assertion_id,
  a.nonprofit_id,
  o.slug as org_slug,
  o.ein as org_ein,
  o.name as org_name,
  a.entity_domain,
  a.entity_id,
  a.field_key,
  a.value_scalar,
  a.value_structured,
  a.verification_level,
  a.confidence,
  a.source_system,
  a.observed_at as freshness_timestamp,
  a.recorded_at
from public.org_assertions a
join public.nonprofits o on o.id = a.nonprofit_id
where a.publication_state = 'public'
  and a.valid_to is null
  and a.deleted_at is null;

grant select on public.public_map_graph to anon, authenticated;

commit;
