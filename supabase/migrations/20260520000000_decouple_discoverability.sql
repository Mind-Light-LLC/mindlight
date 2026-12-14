-- Phase 1: Decouple Discoverability
-- We no longer require a 'ready' state or a completed NOFO parse for a grant to be visible.
-- Instead, we check that it is discoverable (set by ingestion gate) and has not failed processing.

CREATE OR REPLACE FUNCTION public.match_grant_opportunities(
  query_embedding extensions.vector,
  match_threshold double precision DEFAULT 0.1,
  match_count integer DEFAULT 100
)
RETURNS TABLE (
  id uuid,
  title text,
  funder_name text,
  description text,
  amount_min numeric,
  amount_max numeric,
  deadline timestamptz,
  posted_date timestamptz,
  focus_areas text[],
  geographic_focus text[],
  questions jsonb,
  source text,
  eligibility_criteria text,
  application_url text,
  startup_friendly boolean,
  similarity double precision
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
    RETURN QUERY
    SELECT
        go.id,
        go.title,
        go.funder_name,
        go.description,
        go.amount_min,
        go.amount_max,
        go.deadline,
        go.posted_date,
        go.focus_areas,
        go.geographic_focus,
        go.questions,
        go.source,
        go.eligibility_criteria,
        go.application_url,
        go.startup_friendly,
        1 - (go.embedding <=> query_embedding) AS similarity
    FROM public.grant_opportunities go
    WHERE
        go.embedding IS NOT NULL
        AND go.processing_state <> 'failed'
        AND go.is_discoverable IS TRUE
        AND (go.deadline IS NULL OR go.deadline > NOW())
        AND 1 - (go.embedding <=> query_embedding) > match_threshold
    ORDER BY go.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;
