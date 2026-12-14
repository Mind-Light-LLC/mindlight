-- Count-only read of nonprofits.embedding_v3 for the public /our-data surface.
-- anon holds a column-level SELECT allowlist on public.nonprofits that does not
-- include embedding_v3 (42501 on any filter over it), so the count is exposed
-- through a SECURITY DEFINER function that returns one bigint and no row data.
create or replace function public.public_data_embedding_count()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.nonprofits where embedding_v3 is not null
$$;
revoke all on function public.public_data_embedding_count() from public;
grant execute on function public.public_data_embedding_count() to anon, authenticated;
