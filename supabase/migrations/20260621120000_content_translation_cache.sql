-- Content translation cache: machine translations of org DESCRIPTION bodies,
-- keyed by (content_hash, target_locale) so repeat views are cache hits.
-- Holds no PII and never org names. Written only by the content-translate Edge
-- function (service role). Additive, idempotent. No em dashes.

create table if not exists public.content_translation_cache (
  content_hash text not null,
  target_locale text not null,
  source_locale text,
  translated_text text not null,
  provider text not null,
  created_at timestamptz not null default now(),
  primary key (content_hash, target_locale)
);

comment on table public.content_translation_cache is
  'Cache of machine-translated org description bodies, keyed by (content_hash, target_locale). No PII, no org names. Written only by the content-translate Edge function (service role).';

alter table public.content_translation_cache enable row level security;

-- Reads: the cache holds translations of already-public org descriptions (no PII)
-- and has no per-row owner to scope by, so signed-in users may read it. Anonymous
-- callers reach translations through the auth-gated Edge function, not directly.
drop policy if exists "Authenticated can read translation cache" on public.content_translation_cache;
create policy "Authenticated can read translation cache"
  on public.content_translation_cache
  for select
  to authenticated
  using (true);

-- Writes: service role only (the content-translate Edge function). No insert,
-- update, or delete policy is granted to anon or authenticated, so the browser
-- client cannot write; the service role bypasses RLS for the Edge write path.
