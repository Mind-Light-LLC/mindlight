-- crisis_events: the resolved-event cache behind crisis-aware discovery.
--
-- WHY THIS TABLE EXISTS. Hop 1 of crisis discovery spends a bounded Anthropic call with
-- server-side web search to turn "the disaster in Colombia" into a structured fact: what
-- happened, where, when, and which kinds of help it calls for. Without a cache, every
-- visitor asking about the same disaster spends another one. Keyed on a normalized place
-- plus a time bucket, so the thousandth visitor reads the first visitor's resolution.
--
-- The second reason is the more important one. This is the record of what we told donors
-- about a live disaster: the headline we showed, the sources behind it, and when we
-- resolved it. A trust product needs to be able to answer "what did your map say on the
-- 13th, and where did that come from" without reconstructing it from model output.
--
-- Intentionally anon-readable. Resolved events are public facts about public disasters and
-- carry no donor data or PII, the same category as public_map_items. Writes are
-- service-role only, from the crisis-discovery edge function, never from the browser.
--
-- Grants: a new table in public is born granting the full verb set to BOTH anon and
-- authenticated, TRUNCATE included, and TRUNCATE is not subject to RLS. Revoked here in the
-- same file rather than left for a later hardening pass. Revoking anon alone is the trap.

create table if not exists public.crisis_events (
  id uuid primary key default gen_random_uuid(),

  -- Cache key: normalized place plus a time bucket, built by the edge function.
  -- Unique so a concurrent second resolution upserts rather than duplicating.
  query_key text not null unique,

  -- What happened, in the words the map will show.
  headline text not null,
  event_type text not null,
  place_label text not null,
  country_code text,
  occurred_on date,

  -- Affected region. Drives the camera and the response-site leg, never the relevance
  -- leg: match_nonprofits_v4's bbox filters on an organization's HEADQUARTERS, and
  -- responders are overwhelmingly headquartered somewhere other than the disaster.
  min_lat double precision,
  max_lat double precision,
  min_lng double precision,
  max_lng double precision,
  center_lat double precision,
  center_lng double precision,

  -- What kind of help this calls for, and the expanded string hop 2 embeds.
  cause_tags text[] not null default '{}',
  semantic_query text not null,

  -- [{title, url, publisher}]. A headline with no source is not shown, so this is
  -- never legitimately empty for a rendered event.
  sources jsonb not null default '[]'::jsonb,

  -- 'reported' when sourced from live web findings. Reserved for a stronger tier if we
  -- ever ingest an authoritative feed (USGS, GDACS, ReliefWeb).
  confidence text not null default 'reported',

  resolved_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Soft delete, and it earns its place here rather than being contract ceremony. If we
  -- resolve an event wrongly and it reaches donors, we need to STOP SERVING it without
  -- destroying the record of having served it. A hard delete would erase exactly the
  -- evidence the audit trail exists to keep.
  deleted_at timestamptz
);

comment on table public.crisis_events is
  'Resolved world-event cache for crisis-aware discovery. Anon-readable on purpose (public facts about public disasters, no PII). Service-role writes only. Also the audit trail of what the map told donors during a live disaster.';

comment on column public.crisis_events.query_key is
  'Normalized place plus time bucket. Unique: a concurrent second resolution upserts.';

comment on column public.crisis_events.min_lat is
  'Affected-region bbox. Drives the camera and the response-site leg. NEVER passed to match_nonprofits_v4, whose bbox filters on organization headquarters.';

create index if not exists crisis_events_expires_at_idx
  on public.crisis_events (expires_at desc);

create index if not exists crisis_events_country_idx
  on public.crisis_events (country_code)
  where country_code is not null;

-- ── RLS ────────────────────────────────────────────────────────────────────────
alter table public.crisis_events enable row level security;

drop policy if exists crisis_events_public_read on public.crisis_events;
create policy crisis_events_public_read
  on public.crisis_events
  for select
  to anon, authenticated
  using (deleted_at is null);

comment on policy crisis_events_public_read on public.crisis_events is
  'Intentionally public. The Discovery Map is a donor-facing anonymous surface and a resolved disaster is a public fact. No donor data, no PII, no financials on this table.';

-- ── Grants ─────────────────────────────────────────────────────────────────────
-- Read stays. Every write verb comes off BOTH browser roles, including TRUNCATE, which
-- RLS does not filter and where the grant is therefore the only control.
revoke insert, update, delete, truncate on public.crisis_events from anon;
revoke insert, update, delete, truncate on public.crisis_events from authenticated;

grant select on public.crisis_events to anon, authenticated;
