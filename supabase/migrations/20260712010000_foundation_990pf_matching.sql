-- ═══════════════════════════════════════════════════════════════════════════
-- FOUNDATION 990-PF PROSPECTING - matching layer (additive)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- The foundation tables already exist (foundation_profiles,
-- foundation_grants_history, foundation_nonprofit_matches). This migration is
-- ADDITIVE only and adds the matching layer on top:
--   1. pg_trgm + indexes to make grant-history scoring cheap (no LLM, set-based).
--   2. one nullable bookkeeping column (foundation_profiles.last_ingested_at).
--   3. a US-state derivation helper for the nonprofit side of a match.
--   4. match_foundations_for_nonprofit(): rank foundations whose REAL grant
--      history aligns with an org (geography + program/topic + track record +
--      opportunistic mission-embedding), citing the actual grant rows.
--   5. refresh_foundation_matches_for_nonprofit(): persist those matches into
--      foundation_nonprofit_matches (per-org, membership-scoped write).
--
-- Honesty: only foundations with at least one grant that actually matches the
-- org (same state, or a purpose that mentions the org's program keywords) are
-- returned. A foundation with no aligning grant is never surfaced.
--
-- RLS: unchanged. foundation_profiles stays public-read, foundation_grants_history
-- authenticated-read, foundation_nonprofit_matches scoped to the org's team. The
-- read RPC is SECURITY INVOKER; the write RPC is SECURITY DEFINER with an
-- in-body active-membership check and is granted to authenticated + service_role
-- only (never anon).
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Trigram search for cheap purpose / recipient matching ───────────────
-- pg_trgm is created, and pinned to the `public` schema, by
-- 20260701231500_bmf_public_name_search.sql, which runs before this.
--
-- This line used to read `create extension if not exists pg_trgm with schema
-- extensions`. It was already inert (IF NOT EXISTS never moves an existing
-- extension) and it named the wrong schema, which is what made the divergence
-- noted at the bottom of this file look like an unavoidable fact about local
-- stacks rather than a bug with one owner. It is not: the extension now lands
-- in `public` on every environment, so the bare gin_trgm_ops below resolves
-- identically everywhere.

-- ── 2. Bookkeeping column for idempotent re-ingest tracking ────────────────
alter table public.foundation_profiles
  add column if not exists last_ingested_at timestamp with time zone;

comment on column public.foundation_profiles.last_ingested_at is
  'When the 990-PF ingestion last wrote this foundation profile.';

-- ── 3. Indexes to support delete-then-insert and set-based scoring ─────────
create index if not exists idx_foundation_grants_ein_year
  on public.foundation_grants_history (foundation_ein, fiscal_year);

create index if not exists idx_foundation_grants_state
  on public.foundation_grants_history (recipient_state);

-- Unqualified gin_trgm_ops resolves via search_path. This used to carry a note
-- saying pg_trgm lives in `extensions` locally and `public` on prod, so
-- qualifying it would break one or the other. That divergence was real but it
-- was a bug, not a constraint: it came from the bare CREATE EXTENSION above
-- being a no-op against the local image's preinstalled copy. Fixed at the
-- source in 20260701231500, so the extension is in `public` everywhere now.
-- Still leave it bare.
create index if not exists idx_foundation_grants_purpose_trgm
  on public.foundation_grants_history using gin (grant_purpose gin_trgm_ops);

create index if not exists idx_foundation_grants_recipient_name_trgm
  on public.foundation_grants_history using gin (recipient_name gin_trgm_ops);

-- ── 4. Derive a two-letter US state code from free-text org address ────────
-- Best-effort: matches a valid USPS code that precedes a 5-digit ZIP. Returns
-- null when no confident state is present so the geo signal contributes zero
-- rather than guessing.
create or replace function public.mlf_derive_us_state(p_text text)
returns text
language sql
immutable
as $$
  select m[1]
  from regexp_matches(upper(coalesce(p_text, '')), '\m([A-Z]{2})\M\s+\d{5}', 'g') as m
  where m[1] = any (array[
    'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA',
    'KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
    'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT',
    'VA','WA','WV','WI','WY','DC','PR'
  ])
  limit 1;
$$;

comment on function public.mlf_derive_us_state(text) is
  'Best-effort two-letter US state code extracted from a free-text address.';

-- ── 5. Rank foundations by real grant-history alignment ────────────────────
create or replace function public.match_foundations_for_nonprofit(
  p_nonprofit_id text,
  p_limit integer default 20,
  p_min_grants integer default 1
)
returns table (
  foundation_ein text,
  foundation_name text,
  match_score double precision,
  geographic_score double precision,
  topic_score double precision,
  track_record_score double precision,
  embedding_score double precision,
  matched_grants_count integer,
  matched_grant_examples jsonb,
  recommended_grant_size_min bigint,
  recommended_grant_size_max bigint,
  total_giving bigint,
  recommended_approach text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
with target as (
  select
    n.id,
    lower(coalesce(n.category, '')) as category,
    coalesce(n.discovery_tags, array[]::text[]) as tags,
    n.mission_embedding as emb,
    public.mlf_derive_us_state(coalesce(n.mailing_address, n.location, n.service_area)) as state_code
  from public.nonprofits n
  where n.id = p_nonprofit_id
),
tokens as (
  select array(
    select distinct lower(trim(x))
    from unnest((select tags from target) || array[(select category from target)]) as x
    where x is not null and length(trim(x)) >= 3
  ) as toks
),
-- Foundations with at least one grant that aligns with the org (geo or topic).
candidate_eins as (
  select distinct g.foundation_ein
  from public.foundation_grants_history g
  where (
      (select state_code from target) is not null
      and g.recipient_state = (select state_code from target)
    )
    or exists (
      select 1 from unnest((select toks from tokens)) tk
      where g.grant_purpose ilike '%' || tk || '%'
    )
),
grant_rel as (
  select
    g.foundation_ein,
    g.recipient_name,
    g.recipient_state,
    g.fiscal_year,
    g.grant_amount,
    g.grant_purpose,
    g.matched_nonprofit_id,
    (g.recipient_state is not null and g.recipient_state = (select state_code from target)) as geo_hit,
    exists (
      select 1 from unnest((select toks from tokens)) tk
      where g.grant_purpose ilike '%' || tk || '%'
    ) as topic_hit
  from public.foundation_grants_history g
  where g.foundation_ein in (select foundation_ein from candidate_eins)
),
fnd as (
  select
    r.foundation_ein,
    count(*)::int as total_grants,
    count(*) filter (where r.geo_hit)::int as geo_grants,
    count(*) filter (where r.topic_hit)::int as topic_grants,
    count(*) filter (where r.geo_hit or r.topic_hit)::int as relevant_grants,
    percentile_cont(0.25) within group (order by r.grant_amount)::bigint as p25_amt,
    percentile_cont(0.75) within group (order by r.grant_amount)::bigint as p75_amt
  from grant_rel r
  group by r.foundation_ein
),
emb as (
  select
    r.foundation_ein,
    avg(1 - (rn.mission_embedding <=> (select emb from target)))::double precision as avg_sim
  from grant_rel r
  join public.nonprofits rn on rn.id = r.matched_nonprofit_id
  where (select emb from target) is not null
    and rn.mission_embedding is not null
  group by r.foundation_ein
),
scored as (
  select
    f.foundation_ein,
    p.name as foundation_name,
    p.total_giving,
    f.total_grants,
    f.relevant_grants,
    f.p25_amt,
    f.p75_amt,
    least(30.0, 30.0 * f.geo_grants / greatest(f.total_grants, 1)) as geo_score,
    least(35.0, 35.0 * f.topic_grants / greatest(f.total_grants, 1)) as topic_score,
    least(15.0, 5.0 * ln(1 + f.total_grants)) as track_score,
    least(20.0, 20.0 * coalesce(e.avg_sim, 0)) as emb_score
  from fnd f
  join public.foundation_profiles p on p.ein = f.foundation_ein
  left join emb e on e.foundation_ein = f.foundation_ein
  where f.total_grants >= greatest(p_min_grants, 1)
    and f.relevant_grants > 0
)
select
  s.foundation_ein,
  s.foundation_name,
  round((s.geo_score + s.topic_score + s.track_score + s.emb_score)::numeric, 2)::double precision,
  round(s.geo_score::numeric, 2)::double precision,
  round(s.topic_score::numeric, 2)::double precision,
  round(s.track_score::numeric, 2)::double precision,
  round(s.emb_score::numeric, 2)::double precision,
  s.relevant_grants,
  (
    select coalesce(jsonb_agg(picks.ex order by picks.ex_amount desc), '[]'::jsonb)
    from (
      select jsonb_build_object(
        'recipient_name', gr.recipient_name,
        'recipient_state', gr.recipient_state,
        'fiscal_year', gr.fiscal_year,
        'grant_amount', gr.grant_amount,
        'grant_purpose', left(coalesce(gr.grant_purpose, ''), 160)
      ) as ex,
      gr.grant_amount as ex_amount
      from grant_rel gr
      where gr.foundation_ein = s.foundation_ein
        and (gr.geo_hit or gr.topic_hit)
      order by gr.grant_amount desc
      limit 3
    ) picks
  ),
  s.p25_amt,
  s.p75_amt,
  s.total_giving,
  'This foundation made ' || s.relevant_grants ||
    ' grant(s) that align with your mission or region.'
from scored s
order by 3 desc
limit greatest(p_limit, 1);
$$;

comment on function public.match_foundations_for_nonprofit(text, integer, integer) is
  'Rank private foundations whose 990-PF grant history aligns with a nonprofit '
  '(geography + program keywords + track record + optional mission embedding). '
  'Only foundations with a real aligning grant are returned; each row cites '
  'example grants from foundation_grants_history.';

-- ── 6. Persist matches into foundation_nonprofit_matches (membership-scoped) ─
create or replace function public.refresh_foundation_matches_for_nonprofit(
  p_nonprofit_id text,
  p_limit integer default 50
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  -- An authenticated caller must be an active member of the org. A service_role
  -- caller (no auth.uid) is a trusted server / batch job and is allowed. anon is
  -- blocked by the EXECUTE grant below.
  if auth.uid() is not null then
    if not exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = auth.uid()
        and t.status = 'active'
    ) then
      raise exception 'Not authorized to refresh foundation matches for this nonprofit';
    end if;
  end if;

  insert into public.foundation_nonprofit_matches as m (
    foundation_ein, nonprofit_id, match_score, match_reasons,
    similar_grantees_count, similar_grantees_examples,
    recommended_grant_size_min, recommended_grant_size_max,
    recommended_approach, calculated_at
  )
  select
    r.foundation_ein,
    p_nonprofit_id,
    r.match_score,
    jsonb_build_object(
      'geographic', r.geographic_score,
      'topic', r.topic_score,
      'track_record', r.track_record_score,
      'embedding', r.embedding_score,
      'examples', r.matched_grant_examples
    ),
    r.matched_grants_count,
    (
      select array_agg(x->>'recipient_name')
      from jsonb_array_elements(r.matched_grant_examples) x
    ),
    r.recommended_grant_size_min,
    r.recommended_grant_size_max,
    r.recommended_approach,
    now()
  from public.match_foundations_for_nonprofit(p_nonprofit_id, p_limit, 1) r
  on conflict (foundation_ein, nonprofit_id)
  do update set
    match_score = excluded.match_score,
    match_reasons = excluded.match_reasons,
    similar_grantees_count = excluded.similar_grantees_count,
    similar_grantees_examples = excluded.similar_grantees_examples,
    recommended_grant_size_min = excluded.recommended_grant_size_min,
    recommended_grant_size_max = excluded.recommended_grant_size_max,
    recommended_approach = excluded.recommended_approach,
    calculated_at = now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.refresh_foundation_matches_for_nonprofit(text, integer) is
  'Compute and upsert foundation matches for one nonprofit into '
  'foundation_nonprofit_matches. SECURITY DEFINER with an active-membership '
  'check; callable by an org member or a service_role job.';

-- ── 7. Grants: read RPC to authenticated + service_role; write RPC likewise ─
revoke all on function public.match_foundations_for_nonprofit(text, integer, integer) from public;
grant execute on function public.match_foundations_for_nonprofit(text, integer, integer)
  to authenticated, service_role;

revoke all on function public.refresh_foundation_matches_for_nonprofit(text, integer) from public;
grant execute on function public.refresh_foundation_matches_for_nonprofit(text, integer)
  to authenticated, service_role;

grant execute on function public.mlf_derive_us_state(text) to authenticated, service_role;
