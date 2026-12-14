-- 20261011034931_phil_memory_touch_access.sql
--
-- Allocated by: npm run migrations:new -- phil_memory_touch_access
--
-- ============================================================================
-- Recall writes the memory usage signal, and a read never looks like an edit
-- ============================================================================
-- WHY
--   phil_memory_entries.access_count and last_accessed_at have never been
--   written (prod 2026-10-11: zero rows with access_count > 0). The daily
--   phil_memory_decay job lowers confidence on every active or candidate row
--   whose last_accessed_at is NULL or older than 14 days and forgets it at the
--   0.2 floor, so a memory Phil recalls on every turn decays exactly like one
--   nobody reads. Recall (supabase/functions/phil-v3/lib/memoryAccessTouch.ts)
--   now calls this function with the ids it returned.
--
-- WHAT IT DOES
--   1. public.phil_memory_touch_access(p_nonprofit_id, p_ids): one atomic
--      access_count + 1 and last_accessed_at = now() for the given ids, scoped
--      to the org, capped at 50 ids. SECURITY INVOKER: it runs as the caller,
--      and only service_role may execute it (recall runs on the service-role
--      client after membership is verified at ingress).
--   2. The entity_version and updated_at triggers are recreated under the same
--      names, now calling two table-specific functions that skip an update
--      changing ONLY the two access columns. Without that skip every recall
--      would bump entity_version, and a person editing that memory would be
--      refused with "This record changed since you loaded it". Every other
--      update, including a no-op update, fires both exactly as before.
--
--      The skip is decided in a function body over NAMED columns, not in a
--      trigger WHEN clause over to_jsonb(old) / to_jsonb(new). The first
--      version of this file did the latter and failed on production
--      (2026-10-11): phil_memory_entries.fingerprint is GENERATED ALWAYS ...
--      STORED, and Postgres refuses a BEFORE trigger WHEN clause that
--      references NEW generated columns, which any whole-row reference does.
--      The column list in phil_memory_entries_is_access_touch is every
--      non-generated column other than the two access columns, read from
--      production the same day. A column added later must be added there, or
--      a touch that also changes the new column would skip the bump.
--
-- SAFETY
--   Additive functions; triggers replaced in place with CREATE OR REPLACE
--   TRIGGER, so there is no moment without them. The shared
--   increment_entity_version and update_updated_at_column functions are not
--   touched. No data is rewritten. The quota and content_bytes triggers are
--   column-scoped (content, structured_payload, status) and never fire on a
--   touch, so they are left alone.
-- ============================================================================

create or replace function public.phil_memory_touch_access(p_nonprofit_id text, p_ids uuid[])
returns integer
language sql
security invoker
set search_path = ''
as $fn$
  with touched as (
    update public.phil_memory_entries
       set access_count = access_count + 1,
           last_accessed_at = now()
     where nonprofit_id = p_nonprofit_id
       and id = any (p_ids)
       and cardinality(p_ids) <= 50
    returning 1
  )
  select count(*)::integer from touched;
$fn$;

comment on function public.phil_memory_touch_access(text, uuid[]) is
  'Recall usage signal: access_count + 1 and last_accessed_at = now() for the memory rows a Phil recall returned. Service role only.';

revoke all on function public.phil_memory_touch_access(text, uuid[]) from public, anon, authenticated;
grant execute on function public.phil_memory_touch_access(text, uuid[]) to service_role;

-- Did this UPDATE change nothing but access_count and last_accessed_at?
-- Named columns only: see WHAT IT DOES, item 2, for why no whole-row reference.
create or replace function public.phil_memory_entries_is_access_touch(
  o public.phil_memory_entries,
  n public.phil_memory_entries
)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $fn$
  select
    (o.access_count is distinct from n.access_count
      or o.last_accessed_at is distinct from n.last_accessed_at)
    and o.id is not distinct from n.id
    and o.nonprofit_id is not distinct from n.nonprofit_id
    and o.assistant_key is not distinct from n.assistant_key
    and o.conversation_id is not distinct from n.conversation_id
    and o.task_id is not distinct from n.task_id
    and o.memory_type is not distinct from n.memory_type
    and o.scope is not distinct from n.scope
    and o.status is not distinct from n.status
    and o.content is not distinct from n.content
    and o.structured_payload is not distinct from n.structured_payload
    and o.confidence is not distinct from n.confidence
    and o.pinned is not distinct from n.pinned
    and o.source_refs is not distinct from n.source_refs
    and o.approved_by is not distinct from n.approved_by
    and o.supersedes_id is not distinct from n.supersedes_id
    and o.expires_at is not distinct from n.expires_at
    and o.created_at is not distinct from n.created_at
    and o.updated_at is not distinct from n.updated_at
    and o.profile_id is not distinct from n.profile_id
    and o.team_member_id is not distinct from n.team_member_id
    and o.visibility is not distinct from n.visibility
    and o.domain_tags is not distinct from n.domain_tags
    and o.source_asset_id is not distinct from n.source_asset_id
    and o.entity_version is not distinct from n.entity_version
    and o.content_bytes is not distinct from n.content_bytes
    and o.public_shareable is not distinct from n.public_shareable
    and o.valid_from is not distinct from n.valid_from
    and o.valid_to is not distinct from n.valid_to
    and o.observed_at is not distinct from n.observed_at
    and o.recorded_at is not distinct from n.recorded_at
    and o.content_hash is not distinct from n.content_hash
    and o.provided_or_inferred is not distinct from n.provided_or_inferred
    -- extensions.vector: with search_path = '' the bare = operator is not
    -- found (prod dry run 2026-10-12: "operator does not exist:
    -- extensions.vector = extensions.vector"), so name it, null-safe by hand.
    and ((o.embedding is null and n.embedding is null)
      or (o.embedding is not null and n.embedding is not null
          and o.embedding operator(extensions.=) n.embedding))
    and o.embedding_model is not distinct from n.embedding_model
    and o.importance is not distinct from n.importance;
$fn$;

comment on function public.phil_memory_entries_is_access_touch(public.phil_memory_entries, public.phil_memory_entries) is
  'True when an UPDATE on phil_memory_entries changed only access_count and last_accessed_at (a recall touch). Named columns; fingerprint is generated and excluded.';

-- Same effect as public.increment_entity_version(), minus the touch.
-- SECURITY DEFINER (search_path pinned empty, every reference qualified): a
-- trigger runs as the updating user, and authenticated team members update
-- this table directly under "Team can update phil memory entries". The
-- helper above is revoked from them, so an INVOKER trigger would refuse their
-- UPDATE with "permission denied for function" (prod dry run 2026-10-12).
create or replace function public.phil_memory_entries_bump_entity_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if public.phil_memory_entries_is_access_touch(old, new) then
    return new;
  end if;
  new.entity_version = coalesce(old.entity_version, 0) + 1;
  return new;
end;
$fn$;

-- Same effect as public.update_updated_at_column(), minus the touch.
create or replace function public.phil_memory_entries_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if public.phil_memory_entries_is_access_touch(old, new) then
    return new;
  end if;
  new.updated_at = now();
  return new;
end;
$fn$;

-- Functions are born executable by PUBLIC; none of these is for callers.
revoke all on function public.phil_memory_entries_is_access_touch(public.phil_memory_entries, public.phil_memory_entries) from public, anon, authenticated;
revoke all on function public.phil_memory_entries_bump_entity_version() from public, anon, authenticated;
revoke all on function public.phil_memory_entries_touch_updated_at() from public, anon, authenticated;

create or replace trigger trigger_phil_memory_entries_entity_version
  before update on public.phil_memory_entries
  for each row
  execute function public.phil_memory_entries_bump_entity_version();

create or replace trigger trigger_phil_memory_entries_updated_at
  before update on public.phil_memory_entries
  for each row
  execute function public.phil_memory_entries_touch_updated_at();
