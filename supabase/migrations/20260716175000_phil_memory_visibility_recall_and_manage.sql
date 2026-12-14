-- Close the phil_memory_entries visibility leak, on both halves.
--
-- HALF 1 (the RPC): match_phil_memory_entries served the ANN half of the scored
-- recall pool with no visibility predicate, so an admins-only memory (salaries,
-- org risk) or another member's private memory could enter any member's turn.
-- Recall calls it with the service-role client, so RLS never applied. The reader
-- now rides as parameters and the same rule the SELECT policy enforces
-- (20260429103000) is applied in the function body. Params are appended with
-- defaults that FAIL CLOSED (no profile, not admin => team-only), so an older
-- caller that omits them gets the narrowest result rather than the widest.
--
-- HALF 2 (the policy): "Team can manage phil memory entries" was created with no
-- FOR clause, i.e. FOR ALL. In Postgres an ALL policy's USING clause also governs
-- SELECT, and permissive policies are OR'd together, so it silently re-granted
-- every team member SELECT on every row in their org and negated the entire
-- visibility SELECT policy. It is replaced by explicit INSERT / UPDATE / DELETE
-- policies with the same org scope, so writes behave exactly as before and the
-- visibility SELECT policy is once again the only thing granting reads.
--
-- Not destructive: no data is touched, no column is dropped. The write surface is
-- preserved verbatim; only the accidental SELECT grant is removed.

-- HALF 1 -----------------------------------------------------------------------

-- Drop the pre-visibility signature FIRST. Adding parameters (even defaulted ones)
-- via CREATE OR REPLACE does not replace a function, it OVERLOADS it: both the
-- 4-arg and 6-arg forms would remain live, and a 4-arg named call would resolve
-- ambiguously ("function is not unique") or silently bind the unfiltered old body.
-- Dropping first guarantees exactly one, visibility-filtered, definition.
drop function if exists public.match_phil_memory_entries(
  extensions.vector(1024), text, integer, double precision
);

create or replace function public.match_phil_memory_entries(
  query_embedding extensions.vector(1024),
  p_nonprofit_id text,
  match_count integer default 48,
  min_similarity double precision default 0.0,
  p_profile_id uuid default null,
  p_is_admin boolean default false
)
returns table (
  id uuid,
  content text,
  pinned boolean,
  observed_at timestamptz,
  created_at timestamptz,
  importance integer,
  embedding extensions.vector(1024),
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
  select
    m.id,
    m.content,
    m.pinned,
    m.observed_at,
    m.created_at,
    m.importance::integer,
    m.embedding,
    (1 - (m.embedding <=> query_embedding))::double precision as similarity
  from public.phil_memory_entries m
  where m.nonprofit_id = p_nonprofit_id
    and m.valid_to is null
    and m.status in ('active', 'approved')
    and (m.expires_at is null or m.expires_at > now())
    and m.embedding is not null
    and (1 - (m.embedding <=> query_embedding)) >= min_similarity
    and (
      m.visibility = 'team'
      or (m.visibility = 'admins' and coalesce(p_is_admin, false))
      or (
        m.visibility = 'private'
        and (
          (p_profile_id is not null and m.profile_id = p_profile_id)
          or (m.profile_id is null and coalesce(p_is_admin, false))
        )
      )
    )
  order by m.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 128);
$$;

-- HALF 2 -----------------------------------------------------------------------

DROP POLICY IF EXISTS "Team can manage phil memory entries" ON public.phil_memory_entries;

CREATE POLICY "Team can insert phil memory entries"
ON public.phil_memory_entries
FOR INSERT
WITH CHECK (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
);

CREATE POLICY "Team can update phil memory entries"
ON public.phil_memory_entries
FOR UPDATE
USING (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
)
WITH CHECK (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
);

CREATE POLICY "Team can delete phil memory entries"
ON public.phil_memory_entries
FOR DELETE
USING (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
);

COMMENT ON FUNCTION public.match_phil_memory_entries(
  extensions.vector(1024), text, integer, double precision, uuid, boolean
) IS
  'ANN candidate read for scored memory recall. Applies the same visibility rule as the phil_memory_entries SELECT policy; the caller is the service-role client, so the rule must live here. Fails closed when p_profile_id / p_is_admin are omitted.';
