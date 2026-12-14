-- Phase 1: NOFO/RFP resolution + Phil discovery parity (solicitation gate)

ALTER TABLE public.grant_opportunities
  ADD COLUMN IF NOT EXISTS solicitation_resolution_status text NOT NULL DEFAULT 'pending_nofo',
  ADD COLUMN IF NOT EXISTS solicitation_exempt_reason text;

ALTER TABLE public.grant_opportunities
  DROP CONSTRAINT IF EXISTS grant_opportunities_solicitation_resolution_status_check;

ALTER TABLE public.grant_opportunities
  ADD CONSTRAINT grant_opportunities_solicitation_resolution_status_check
  CHECK (
    solicitation_resolution_status = ANY (
      ARRAY[
        'pending_nofo'::text,
        'rfp_pdf'::text,
        'rfp_html'::text,
        'exempt'::text
      ]
    )
  );

COMMENT ON COLUMN public.grant_opportunities.solicitation_resolution_status IS
  'Phase 1 gate: pending_nofo | rfp_pdf | rfp_html | exempt — Phil should not rank pending_nofo';
COMMENT ON COLUMN public.grant_opportunities.solicitation_exempt_reason IS
  'Machine-stable code when resolution is exempt (e.g. forecast_only, verified_description_only_audited)';

-- Rows that already expose a solicitation file path
UPDATE public.grant_opportunities
SET solicitation_resolution_status = 'rfp_pdf',
    solicitation_exempt_reason = NULL
WHERE solicitation_resolution_status = 'pending_nofo'
  AND (
    (solicitation_pdf_url IS NOT NULL AND TRIM(BOTH FROM solicitation_pdf_url) <> '')
    OR (nofo_file_url IS NOT NULL AND TRIM(BOTH FROM nofo_file_url) <> '')
  );

-- Pipeline-ready corpus without persisted PDF URL (historic / description-only path)
UPDATE public.grant_opportunities
SET solicitation_resolution_status = 'exempt',
    solicitation_exempt_reason = COALESCE(
      solicitation_exempt_reason,
      'legacy_ready_without_tracked_pdf'
    )
WHERE processing_state = 'ready'
  AND solicitation_resolution_status = 'pending_nofo';

CREATE INDEX IF NOT EXISTS idx_grant_opportunities_solicitation_resolution
  ON public.grant_opportunities (solicitation_resolution_status);

-- Narrow discovery vector RPC to non-pending solicitation resolution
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
        AND go.processing_state = 'ready'
        AND go.is_discoverable IS NOT FALSE
        AND go.solicitation_resolution_status <> 'pending_nofo'
        AND (go.deadline IS NULL OR go.deadline > NOW())
        AND 1 - (go.embedding <=> query_embedding) > match_threshold
    ORDER BY go.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;
