-- 20260812174429_move_foundation_matching_to_embedding_v3.sql
--
-- Allocated by: npm run migrations:new -- move_foundation_matching_to_embedding_v3
--
-- Moves foundation matching off the legacy 768-dim nonprofits.mission_embedding and
-- onto the Voyage 1024-dim nonprofits.embedding_v3, so the embedding leg of the match
-- score stops being dead weight.
--
-- match_foundations_for_nonprofit scores a foundation out of 100:
--   geography 30 + topic 35 + track record 15 + EMBEDDING 20.
--
-- The embedding leg reads nonprofits.mission_embedding on both sides: the target org
-- and each historical grantee. Verified live 2026-08-12, by object:
-- mission_embedding is non-null on ZERO of 69 rows, and so is mission_embedding_v3.
-- `avg_sim` is therefore always NULL, `coalesce(e.avg_sim, 0)` makes emb_score a
-- constant 0, and every foundation has been scored out of 80 while the function
-- reports a figure the caller reads as out of 100. On embedding_v3, 65 of 68 active
-- orgs carry a vector, so the leg starts contributing for the first time.
--
-- Self-contained: both sides of the comparison are columns on public.nonprofits, so
-- there is no caller-supplied query vector and no query-embedding source to move with
-- it. The signature, the RETURN TABLE shape and the score weights are unchanged.
--
-- NOT changed, and deliberately: public.refresh_foundation_matches_for_nonprofit reads
-- as a legacy-column reader to a grep because it builds
-- jsonb_build_object(..., 'embedding', r.embedding_score, ...). That 'embedding' is a
-- JSON key literal and r.embedding_score is a column of THIS function's result, so it
-- touches no vector column and needs no migration.
--
-- Not destructive: no column is dropped here. Retiring the legacy columns is ledger
-- T150 and is gated on preconditions stated there.

begin;

create or replace function public.match_foundations_for_nonprofit(
    p_nonprofit_id text,
    p_limit integer default 20,
    p_min_grants integer default 1
)
returns table(
    foundation_ein text, foundation_name text, match_score double precision,
    geographic_score double precision, topic_score double precision,
    track_record_score double precision, embedding_score double precision,
    matched_grants_count integer, matched_grant_examples jsonb,
    recommended_grant_size_min bigint, recommended_grant_size_max bigint,
    total_giving bigint, recommended_approach text
)
language sql
stable
set search_path to 'public', 'extensions'
as $function$
with target as (
  select n.id, lower(coalesce(n.category, '')) as category,
    coalesce(n.discovery_tags, array[]::text[]) as tags, n.embedding_v3 as emb,
    public.mlf_derive_us_state(coalesce(n.mailing_address, n.location, n.service_area)) as state_code
  from public.nonprofits n where n.id = p_nonprofit_id),
tokens as (
  select array(select distinct lower(trim(x))
    from unnest((select tags from target) || array[(select category from target)]) as x
    where x is not null and length(trim(x)) >= 3) as toks),
candidate_eins as (
  select distinct g.foundation_ein from public.foundation_grants_history g
  where ((select state_code from target) is not null and g.recipient_state = (select state_code from target))
    or exists (select 1 from unnest((select toks from tokens)) tk where g.grant_purpose ilike '%' || tk || '%')),
grant_rel as (
  select g.foundation_ein, g.recipient_name, g.recipient_state, g.fiscal_year, g.grant_amount,
    g.grant_purpose, g.matched_nonprofit_id,
    (g.recipient_state is not null and g.recipient_state = (select state_code from target)) as geo_hit,
    exists (select 1 from unnest((select toks from tokens)) tk where g.grant_purpose ilike '%' || tk || '%') as topic_hit
  from public.foundation_grants_history g
  where g.foundation_ein in (select foundation_ein from candidate_eins)),
fnd as (
  select r.foundation_ein, count(*)::int as total_grants,
    count(*) filter (where r.geo_hit)::int as geo_grants,
    count(*) filter (where r.topic_hit)::int as topic_grants,
    count(*) filter (where r.geo_hit or r.topic_hit)::int as relevant_grants,
    percentile_cont(0.25) within group (order by r.grant_amount)::bigint as p25_amt,
    percentile_cont(0.75) within group (order by r.grant_amount)::bigint as p75_amt
  from grant_rel r group by r.foundation_ein),
emb as (
  select r.foundation_ein, avg(1 - (rn.embedding_v3 <=> (select emb from target)))::double precision as avg_sim
  from grant_rel r join public.nonprofits rn on rn.id = r.matched_nonprofit_id
  where (select emb from target) is not null and rn.embedding_v3 is not null
  group by r.foundation_ein),
scored as (
  select f.foundation_ein, p.name as foundation_name, p.total_giving, f.total_grants, f.relevant_grants,
    f.p25_amt, f.p75_amt,
    least(30.0, 30.0 * f.geo_grants / greatest(f.total_grants, 1)) as geo_score,
    least(35.0, 35.0 * f.topic_grants / greatest(f.total_grants, 1)) as topic_score,
    least(15.0, 5.0 * ln(1 + f.total_grants)) as track_score,
    least(20.0, 20.0 * coalesce(e.avg_sim, 0)) as emb_score
  from fnd f join public.foundation_profiles p on p.ein = f.foundation_ein
  left join emb e on e.foundation_ein = f.foundation_ein
  where f.total_grants >= greatest(p_min_grants, 1) and f.relevant_grants > 0)
select s.foundation_ein, s.foundation_name,
  round((s.geo_score + s.topic_score + s.track_score + s.emb_score)::numeric, 2)::double precision,
  round(s.geo_score::numeric, 2)::double precision, round(s.topic_score::numeric, 2)::double precision,
  round(s.track_score::numeric, 2)::double precision, round(s.emb_score::numeric, 2)::double precision,
  s.relevant_grants,
  (select coalesce(jsonb_agg(picks.ex order by picks.ex_amount desc), '[]'::jsonb)
    from (select jsonb_build_object('recipient_name', gr.recipient_name, 'recipient_state', gr.recipient_state,
        'fiscal_year', gr.fiscal_year, 'grant_amount', gr.grant_amount,
        'grant_purpose', left(coalesce(gr.grant_purpose, ''), 160)) as ex, gr.grant_amount as ex_amount
      from grant_rel gr where gr.foundation_ein = s.foundation_ein and (gr.geo_hit or gr.topic_hit)
      order by gr.grant_amount desc limit 3) picks),
  s.p25_amt, s.p75_amt, s.total_giving,
  'This foundation made ' || s.relevant_grants || ' grant(s) that align with your mission or region.'
from scored s order by 3 desc limit greatest(p_limit, 1);
$function$;

-- Every function is born granted to PUBLIC on a fresh create (create-or-replace keeps
-- the existing ACL, but this file must be correct applied anywhere, including an
-- environment where the function does not exist yet). Revoke, then restore exactly the
-- grants introspected live on 2026-08-12 and nothing wider.
revoke all on function public.match_foundations_for_nonprofit(text, integer, integer) from public;
grant execute on function public.match_foundations_for_nonprofit(text, integer, integer) to anon;
grant execute on function public.match_foundations_for_nonprofit(text, integer, integer) to authenticated;
grant execute on function public.match_foundations_for_nonprofit(text, integer, integer) to service_role;

-- Not a SEC-02 surface and it must not become one: this function is SECURITY INVOKER
-- (LANGUAGE sql STABLE, no security definer clause), so anon and authenticated reach
-- public.foundation_grants_history, public.foundation_profiles and public.nonprofits
-- through it under their OWN privileges and RLS, exactly as if they had written the
-- query themselves. SEC-02 counts definer functions only. Adding `security definer`
-- here would create a new anon-executable definer surface and would need a named
-- exemption; it is not needed and is not added.

commit;
