-- Wave 3: donor thank-you trail on gifts (mid-market stewardship).
-- Minimal column pair; no soft-credit graph.

alter table public.donations
  add column if not exists thanked_at timestamptz null;

alter table public.donations
  add column if not exists thanked_by uuid null references auth.users(id) on delete set null;

comment on column public.donations.thanked_at is
  'When a steward marked this gift thanked (one-click trail).';
comment on column public.donations.thanked_by is
  'auth.users id of who marked the thank-you.';

create index if not exists donations_nonprofit_thanked_at_idx
  on public.donations (nonprofit_id, thanked_at)
  where thanked_at is null;
