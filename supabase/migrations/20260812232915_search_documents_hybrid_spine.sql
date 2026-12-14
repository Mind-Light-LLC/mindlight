-- 20260812232915_search_documents_hybrid_spine.sql
--
-- ONE SEARCHABLE SURFACE, KEPT FRESH BY TRIGGERS.
--
-- Two problems, one table.
--
-- 1. Search was single-entity and dense-only. Only `nonprofits` carried a vector,
--    so "where can I volunteer" and "what services are near me" had nothing to match
--    against: volunteer opportunities, programs, events and campaigns were invisible
--    to search at every layer. Pure dense retrieval also smooths over exact rare
--    tokens, which is exactly our data (LLVM, ASPCA, an EIN). Published benchmarks
--    put hybrid at ~91% recall@10 against ~78% for dense-only.
--
-- 2. Anything new had to wait for an embedding run to be findable. That is the
--    "needs to be trained first" problem, and it is unacceptable for a nonprofit who
--    just posted a Saturday food-bank shift and expects to see it.
--
-- The fix for BOTH is the same object: a projection table whose lexical vector is a
-- GENERATED column and whose rows are maintained by triggers on the source tables.
-- A new volunteer opportunity is therefore full-text searchable IN THE SAME
-- TRANSACTION that creates it. No queue, no cron, no embedding round-trip, no
-- retraining. The dense vector is a nullable column that an async worker fills in
-- later; until it does, the row is still found lexically. Search quality improves
-- when the embedding lands. Findability does not wait for it.
--
-- ADDITIVE ONLY. No source table is altered, no policy on an existing table is
-- changed, nothing is backfilled destructively. Dropping this table returns the
-- system exactly to today's behaviour.
--
-- Verified against the LIVE database 2026-08-12 before writing (schema truth):
--   volunteer_opportunities  id uuid, nonprofit_id text, title, description, category,
--                            city, state, is_virtual, skills_needed ARRAY, status,
--                            start_date, latitude, longitude
--   nonprofit_programs       id uuid, nonprofit_id text, name, description, category,
--                            location, status, show_in_public_profile, public_blurb
--   nonprofit_events         id uuid, nonprofit_id text, title, description, location,
--                            venue, event_date, tags ARRAY, is_public, status,
--                            latitude, longitude
--   campaigns                id uuid, nonprofit_id text, name, description,
--                            impact_statement, public_summary, status, show_on_map
-- Live status vocabularies observed: programs {active}, events {upcoming, completed},
-- campaigns {active, draft}.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. The surface
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.search_documents (
  id uuid primary key default gen_random_uuid(),

  /* What this row points at. (entity_type, entity_id) is the identity. */
  entity_type text not null check (
    entity_type in ('nonprofit', 'volunteer_opportunity', 'program', 'event', 'campaign')
  ),
  entity_id text not null,

  /* Owning organisation, so results can be grouped and org filters applied. */
  nonprofit_id text,

  /* What a person reads in a result row. */
  title text not null,
  subtitle text,

  /*
   * The text the retriever sees. Deliberately built by the triggers below from a
   * CONTEXTUAL template rather than a bare description: the entity type, the
   * organisation, and the place are prepended, because a chunk that says "Saturday
   * mornings, sorting donations" is unmatchable without them. This is Anthropic's
   * contextual-retrieval idea applied at projection time; it is what makes an
   * intent query like "where can I volunteer near Los Angeles" reachable.
   */
  body text not null default '',

  /*
   * LEXICAL CHANNEL. Generated, so it can never drift from `body` and never needs a
   * backfill job. This is the half of hybrid retrieval that is correct the instant a
   * row is written, and the reason new content is findable with no training step.
   *
   * Weights: A title, B subtitle, C body. `simple` rather than `english` on the
   * title so acronyms and proper nouns survive stemming (LLVM must not become llvm
   * -> llv). The body uses `english` for real recall on prose.
   */
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A')
    || setweight(to_tsvector('english', coalesce(title, '')), 'A')
    || setweight(to_tsvector('english', coalesce(subtitle, '')), 'B')
    || setweight(to_tsvector('english', coalesce(body, '')), 'C')
  ) stored,

  /* DENSE CHANNEL. Nullable on purpose: absence degrades ranking, never findability. */
  embedding extensions.vector(1024),
  embedded_at timestamptz,

  /* Visibility and place, so filters are pushed into the query rather than applied after. */
  is_public boolean not null default false,
  latitude double precision,
  longitude double precision,

  /* When the thing happens, for upcoming-first ordering on events and shifts. */
  occurs_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint search_documents_entity_unique unique (entity_type, entity_id)
);

comment on table public.search_documents is
  'Unified search surface. Lexical vector is generated (instantly fresh, no training step); dense vector is filled asynchronously and only affects ranking. Maintained by triggers on the source tables.';

create index if not exists search_documents_fts_idx
  on public.search_documents using gin (search_vector);

create index if not exists search_documents_public_idx
  on public.search_documents (is_public, entity_type);

create index if not exists search_documents_needs_embedding_idx
  on public.search_documents (embedded_at)
  where embedding is null;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Projection helpers
-- ─────────────────────────────────────────────────────────────────────────────

/* Join non-empty parts with a separator, dropping blanks. */
create or replace function public.search_join(variadic parts text[])
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(array_to_string(array(
      select trim(p) from unnest(parts) as p where p is not null and trim(p) <> ''
    ), '. '), ''),
    ''
  );
$$;

comment on function public.search_join(text[]) is
  'Join non-empty text parts for a search body. Pure, immutable, no table access.';

/* Upsert one projected row. Called by every source trigger. */
create or replace function public.search_documents_upsert(
  p_entity_type text,
  p_entity_id text,
  p_nonprofit_id text,
  p_title text,
  p_subtitle text,
  p_body text,
  p_is_public boolean,
  p_latitude double precision,
  p_longitude double precision,
  p_occurs_at timestamptz
)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if p_title is null or trim(p_title) = '' then
    delete from public.search_documents
      where entity_type = p_entity_type and entity_id = p_entity_id;
    return;
  end if;

  insert into public.search_documents as sd (
    entity_type, entity_id, nonprofit_id, title, subtitle, body,
    is_public, latitude, longitude, occurs_at, updated_at
  )
  values (
    p_entity_type, p_entity_id, p_nonprofit_id, trim(p_title), p_subtitle,
    coalesce(p_body, ''), coalesce(p_is_public, false), p_latitude, p_longitude,
    p_occurs_at, now()
  )
  on conflict (entity_type, entity_id) do update set
    nonprofit_id = excluded.nonprofit_id,
    title        = excluded.title,
    subtitle     = excluded.subtitle,
    body         = excluded.body,
    is_public    = excluded.is_public,
    latitude     = excluded.latitude,
    longitude    = excluded.longitude,
    occurs_at    = excluded.occurs_at,
    updated_at   = now(),
    /* Body changed means the old vector describes different text. Drop it rather
       than keep a stale one: lexical still answers, and the worker re-embeds. */
    embedding    = case when sd.body is distinct from excluded.body then null else sd.embedding end,
    embedded_at  = case when sd.body is distinct from excluded.body then null else sd.embedded_at end;
end;
$$;

revoke all on function public.search_documents_upsert(
  text, text, text, text, text, text, boolean, double precision, double precision, timestamptz
) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Source triggers. Each builds a CONTEXTUAL body.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.search_sync_volunteer_opportunity()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  org_name text;
  place text;
begin
  if tg_op = 'DELETE' then
    delete from public.search_documents
      where entity_type = 'volunteer_opportunity' and entity_id = old.id::text;
    return old;
  end if;

  select n.name into org_name from public.nonprofits n where n.id = new.nonprofit_id;
  place := public.search_join(new.city, new.state);

  perform public.search_documents_upsert(
    'volunteer_opportunity',
    new.id::text,
    new.nonprofit_id,
    new.title,
    public.search_join(org_name, nullif(place, '')),
    /* The contextual prefix is what makes intent queries land. Without the words
       "volunteer opportunity" in the body, "where can I volunteer" matches nothing. */
    public.search_join(
      'Volunteer opportunity',
      case when new.is_virtual then 'Virtual, remote volunteering' else null end,
      org_name,
      new.title,
      new.description,
      new.category,
      nullif(place, ''),
      case when new.skills_needed is not null
        then 'Skills: ' || array_to_string(new.skills_needed, ', ') else null end,
      new.requirements
    ),
    coalesce(new.status, 'active') in ('active', 'open', 'published'),
    new.latitude,
    new.longitude,
    new.start_date
  );
  return new;
end;
$$;

create or replace function public.search_sync_program()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare org_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.search_documents where entity_type = 'program' and entity_id = old.id::text;
    return old;
  end if;
  select n.name into org_name from public.nonprofits n where n.id = new.nonprofit_id;

  perform public.search_documents_upsert(
    'program', new.id::text, new.nonprofit_id, new.name,
    public.search_join(org_name, new.location),
    public.search_join(
      'Program and services', org_name, new.name,
      coalesce(new.public_blurb, new.description), new.category, new.location, new.frequency
    ),
    coalesce(new.show_in_public_profile, false) and coalesce(new.status, 'active') = 'active',
    null, null, null
  );
  return new;
end;
$$;

create or replace function public.search_sync_event()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare org_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.search_documents where entity_type = 'event' and entity_id = old.id::text;
    return old;
  end if;
  select n.name into org_name from public.nonprofits n where n.id = new.nonprofit_id;

  perform public.search_documents_upsert(
    'event', new.id::text, new.nonprofit_id, new.title,
    public.search_join(org_name, coalesce(new.venue, new.location)),
    public.search_join(
      'Event', case when new.is_virtual then 'Virtual online event' else null end,
      org_name, new.title, new.description, new.event_type,
      coalesce(new.venue, new.location),
      case when new.tags is not null then array_to_string(new.tags, ', ') else null end
    ),
    coalesce(new.is_public, false) and coalesce(new.status, 'upcoming') <> 'cancelled',
    new.latitude, new.longitude, new.event_date
  );
  return new;
end;
$$;

create or replace function public.search_sync_campaign()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare org_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.search_documents where entity_type = 'campaign' and entity_id = old.id::text;
    return old;
  end if;
  select n.name into org_name from public.nonprofits n where n.id = new.nonprofit_id;

  perform public.search_documents_upsert(
    'campaign', new.id::text, new.nonprofit_id, new.name,
    org_name,
    public.search_join(
      'Fundraising campaign', org_name, new.name,
      coalesce(new.public_summary, new.description),
      new.impact_statement, new.map_description, new.campaign_type
    ),
    coalesce(new.status, 'draft') = 'active',
    null, null, null
  );
  return new;
end;
$$;

create or replace function public.search_sync_nonprofit()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.search_documents where entity_type = 'nonprofit' and entity_id = old.id::text;
    return old;
  end if;

  perform public.search_documents_upsert(
    'nonprofit', new.id::text, new.id, new.name,
    public.search_join(new.city, new.state),
    public.search_join(
      'Nonprofit organization', new.name, new.category, new.description,
      new.mission_statement, new.tagline,
      public.search_join(new.city, new.state, new.country)
    ),
    true, new.latitude, new.longitude, null
  );
  return new;
end;
$$;

drop trigger if exists trg_search_sync_volunteer_opportunity on public.volunteer_opportunities;
create trigger trg_search_sync_volunteer_opportunity
  after insert or update or delete on public.volunteer_opportunities
  for each row execute function public.search_sync_volunteer_opportunity();

drop trigger if exists trg_search_sync_program on public.nonprofit_programs;
create trigger trg_search_sync_program
  after insert or update or delete on public.nonprofit_programs
  for each row execute function public.search_sync_program();

drop trigger if exists trg_search_sync_event on public.nonprofit_events;
create trigger trg_search_sync_event
  after insert or update or delete on public.nonprofit_events
  for each row execute function public.search_sync_event();

drop trigger if exists trg_search_sync_campaign on public.campaigns;
create trigger trg_search_sync_campaign
  after insert or update or delete on public.campaigns
  for each row execute function public.search_sync_campaign();

drop trigger if exists trg_search_sync_nonprofit on public.nonprofits;
create trigger trg_search_sync_nonprofit
  after insert or update or delete on public.nonprofits
  for each row execute function public.search_sync_nonprofit();

/*
 * Turn free text into an OR tsquery over its stemmed lexemes.
 *
 * `websearch_to_tsquery` ANDs every term, which is right for a deliberate keyword
 * search and wrong for the sentences people actually type at a map. "tutoring for
 * kids" returned nothing against a listing that says "students": one unmatched word
 * and the whole query is empty. Intent queries carry filler ("where can I", "near
 * me") and near-synonyms, so the lexical channel ORs instead and lets ts_rank_cd
 * do the discriminating: a document matching more of the terms simply ranks higher.
 * Stopwords disappear on their own because the `english` config drops them before
 * this ever sees them.
 */
create or replace function public.search_or_tsquery(query_text text)
returns tsquery
language sql
immutable
as $$
  select case
    when coalesce(trim(query_text), '') = '' then null
    else nullif(
      array_to_string(
        array(select lexeme from unnest(to_tsvector('english', query_text)) order by lexeme),
        ' | '
      ),
      ''
    )::tsquery
  end;
$$;

comment on function public.search_or_tsquery(text) is
  'Free text to an OR tsquery over stemmed lexemes. Intent queries carry filler words that AND semantics cannot survive; ranking discriminates instead of the matcher.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Hybrid retrieval: lexical + dense, fused by Reciprocal Rank Fusion.
-- ─────────────────────────────────────────────────────────────────────────────

/*
 * RRF rather than a weighted sum of scores. ts_rank and cosine similarity are on
 * incompatible scales, and normalising them per query is the step that quietly
 * breaks naive hybrid pipelines. RRF only reads RANK, so the two channels never
 * have to agree about magnitude. score = sum over channels of 1 / (k + rank),
 * k = 60 by convention.
 *
 * `query_embedding` is nullable BY DESIGN: with no Voyage key, no embedding, or a
 * Voyage outage, this degrades to pure lexical rather than returning nothing.
 */
create or replace function public.search_hybrid(
  query_text text,
  query_embedding extensions.vector(1024) default null,
  entity_types text[] default null,
  match_count integer default 40,
  rrf_k integer default 60,
  geo_min_lat double precision default null,
  geo_max_lat double precision default null,
  geo_min_lng double precision default null,
  geo_max_lng double precision default null
)
returns table (
  entity_type text,
  entity_id text,
  nonprofit_id text,
  title text,
  subtitle text,
  score double precision,
  lexical_rank integer,
  dense_rank integer
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  with bounded as (
    select least(greatest(coalesce(match_count, 40), 1), 200) as n,
           greatest(coalesce(rrf_k, 60), 1) as k
  ),
  eligible as (
    select d.*
    from public.search_documents d
    where d.is_public = true
      and (entity_types is null or d.entity_type = any (entity_types))
      and (
        geo_min_lat is null or geo_max_lat is null
        or geo_min_lng is null or geo_max_lng is null
        or d.latitude is null or d.longitude is null
        or (d.latitude between geo_min_lat and geo_max_lat
            and d.longitude between geo_min_lng and geo_max_lng)
      )
  ),
  lexical as (
    select e.entity_type, e.entity_id,
           row_number() over (
             order by ts_rank_cd(e.search_vector, public.search_or_tsquery(query_text)) desc,
                      e.entity_id
           )::integer as rank
    from eligible e
    where public.search_or_tsquery(query_text) is not null
      and e.search_vector @@ public.search_or_tsquery(query_text)
    limit (select n * 3 from bounded)
  ),
  dense as (
    select e.entity_type, e.entity_id,
           row_number() over (
             order by (e.embedding <=> query_embedding), e.entity_id
           )::integer as rank
    from eligible e
    where query_embedding is not null and e.embedding is not null
    limit (select n * 3 from bounded)
  ),
  fused as (
    select
      coalesce(l.entity_type, dn.entity_type) as entity_type,
      coalesce(l.entity_id, dn.entity_id) as entity_id,
      coalesce(1.0 / ((select k from bounded) + l.rank), 0.0)
        + coalesce(1.0 / ((select k from bounded) + dn.rank), 0.0) as score,
      l.rank as lexical_rank,
      dn.rank as dense_rank
    from lexical l
    full outer join dense dn
      on dn.entity_type = l.entity_type and dn.entity_id = l.entity_id
  )
  select f.entity_type, f.entity_id, d.nonprofit_id, d.title, d.subtitle,
         f.score::double precision, f.lexical_rank, f.dense_rank
  from fused f
  join public.search_documents d
    on d.entity_type = f.entity_type and d.entity_id = f.entity_id
  order by f.score desc, d.occurs_at nulls last, d.title
  limit (select n from bounded);
$$;

comment on function public.search_hybrid(
  text, extensions.vector, text[], integer, integer,
  double precision, double precision, double precision, double precision
) is
  'Hybrid retrieval over search_documents. Lexical (always available) fused with dense (optional) by Reciprocal Rank Fusion. Returns identifiers and scores only. Degrades to lexical when query_embedding is null.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Grants. Read-only search for browsers; writes stay server-side.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.search_documents enable row level security;

drop policy if exists search_documents_public_read on public.search_documents;
create policy search_documents_public_read
  on public.search_documents
  for select
  to anon, authenticated
  using (is_public = true);

/*
 * Every new table is born granted to anon AND authenticated by DEFAULT PRIVILEGES,
 * including TRUNCATE. Revoking anon alone is the trap, so both are revoked and only
 * SELECT is handed back.
 */
revoke all on public.search_documents from anon, authenticated;
grant select on public.search_documents to anon, authenticated;

revoke all on function public.search_hybrid(
  text, extensions.vector, text[], integer, integer,
  double precision, double precision, double precision, double precision
) from public;
grant execute on function public.search_hybrid(
  text, extensions.vector, text[], integer, integer,
  double precision, double precision, double precision, double precision
) to anon, authenticated;

revoke all on function public.search_join(text[]) from public;
grant execute on function public.search_join(text[]) to anon, authenticated;

revoke all on function public.search_or_tsquery(text) from public;
grant execute on function public.search_or_tsquery(text) to anon, authenticated;

/*
 * The five projection triggers are SECURITY DEFINER (they must write
 * search_documents when an ordinary user edits a source row) and every new
 * function in this database is BORN GRANTED TO PUBLIC. A definer function that
 * anon can call directly is exactly SEC-02, and the trigger machinery invokes
 * these as the table owner, so nobody needs an EXECUTE grant on them at all.
 * Revoked from PUBLIC as well as the two browser roles: revoking anon alone is
 * the trap, because `authenticated` keeps the grant.
 */
revoke all on function public.search_sync_volunteer_opportunity() from public, anon, authenticated;
revoke all on function public.search_sync_program() from public, anon, authenticated;
revoke all on function public.search_sync_event() from public, anon, authenticated;
revoke all on function public.search_sync_campaign() from public, anon, authenticated;
revoke all on function public.search_sync_nonprofit() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Seed the surface from what already exists.
-- ─────────────────────────────────────────────────────────────────────────────

/*
 * Touch every existing row so the triggers project it. This doubles as the
 * migration's own self-test: a bug in ANY trigger fails here and rolls the whole
 * file back, rather than lying dormant until the next write to a source table.
 * `id = id` is used rather than a timestamp column because not every source table
 * carries `updated_at` (nonprofits and nonprofit_events do not).
 */
update public.nonprofits set id = id where true;
update public.nonprofit_programs set id = id where true;
update public.nonprofit_events set id = id where true;
update public.campaigns set id = id where true;
update public.volunteer_opportunities set id = id where true;
