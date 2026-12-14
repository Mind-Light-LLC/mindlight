-- creation_context provenance home for the Creation Studio wave.
-- Additive only. RLS unchanged (both tables already have RLS enabled). No data change.
alter table public.campaigns
  add column if not exists creation_context jsonb;
comment on column public.campaigns.creation_context is
  'Creation Studio provenance: drivers, blueprintId, source. Set by Slice 1 (campaigns).';

alter table public.nonprofit_grant_applications
  add column if not exists creation_context jsonb;
comment on column public.nonprofit_grant_applications.creation_context is
  'Creation Studio provenance: drivers, blueprintId, source. Set by Slice 2 (grants).';
