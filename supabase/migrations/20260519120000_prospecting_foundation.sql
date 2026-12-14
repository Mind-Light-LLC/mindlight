-- Phase 2 — Phil recruitment intelligence: prospecting job queue + nonprofit leads.
--
-- Phil's `find_nonprofit_prospects` capability enqueues a prospecting_jobs row; the
-- Python prospecting worker (scripts/agents/orchestrators/prospecting_worker.py) scrapes
-- public sources, scores candidates against the canonical nonprofit spec, and writes
-- nonprofit_prospects leads for Mind Light staff to review and recruit.
--
-- These are recruitment LEADS, not public directory rows — a prospect becomes a
-- `nonprofits` row only when the org chooses to self-onboard (Phase 3). Both tables
-- are staff-only; the worker uses the service-role key, which bypasses RLS.

-- ── prospecting_jobs: the discovery job queue ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.prospecting_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid,
  status text NOT NULL DEFAULT 'pending',
  criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb,
  prospects_created integer NOT NULL DEFAULT 0,
  error text,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT prospecting_jobs_status_check
    CHECK (status IN ('pending', 'processing', 'completed', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_prospecting_jobs_status_created
  ON public.prospecting_jobs (status, created_at);

COMMENT ON TABLE public.prospecting_jobs IS
  'Phil recruitment-intelligence job queue. The find_nonprofit_prospects capability INSERTs a job; the Python prospecting worker polls pending rows and writes nonprofit_prospects.';

-- ── nonprofit_prospects: discovered recruitment leads ───────────────────────
CREATE TABLE IF NOT EXISTS public.nonprofit_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES public.prospecting_jobs (id) ON DELETE SET NULL,
  -- identity
  name text NOT NULL,
  ein text,
  -- discovered public data (990 / web enrichment — never authoritative org state)
  category text,
  description text,
  mission text,
  website_url text,
  location text,
  -- recruitment scoring against the canonical nonprofit spec (Phase 1)
  completeness_score integer NOT NULL DEFAULT 0,
  completeness_tier text,
  -- per-field source attribution (data-privacy manifesto: enrichment must be auditable)
  provenance jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- recruitment lifecycle
  status text NOT NULL DEFAULT 'new',
  notes text,
  -- set once the prospect is recruited and self-onboards (Phase 3)
  converted_nonprofit_id text REFERENCES public.nonprofits (id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamp with time zone NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT nonprofit_prospects_status_check
    CHECK (status IN ('new', 'contacted', 'recruited', 'dismissed'))
);

CREATE INDEX IF NOT EXISTS idx_nonprofit_prospects_status
  ON public.nonprofit_prospects (status);
CREATE INDEX IF NOT EXISTS idx_nonprofit_prospects_job_id
  ON public.nonprofit_prospects (job_id);
-- Dedup discovered orgs by EIN. Postgres treats NULLs as distinct, so EIN-less
-- prospects are still allowed; the worker can upsert on this index.
CREATE UNIQUE INDEX IF NOT EXISTS idx_nonprofit_prospects_ein
  ON public.nonprofit_prospects (ein);

COMMENT ON TABLE public.nonprofit_prospects IS
  'Discovered nonprofit recruitment leads (staff-facing). NOT public directory rows — a prospect becomes a nonprofits row only when the org self-onboards. Populated by the Python prospecting worker.';

-- ── RLS: staff-only (Mind Light platform admins) ────────────────────────────
ALTER TABLE public.prospecting_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_prospects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prospecting_jobs staff manage"
  ON public.prospecting_jobs
  FOR ALL
  USING (_internal.is_platform_admin())
  WITH CHECK (_internal.is_platform_admin());

CREATE POLICY "nonprofit_prospects staff manage"
  ON public.nonprofit_prospects
  FOR ALL
  USING (_internal.is_platform_admin())
  WITH CHECK (_internal.is_platform_admin());

GRANT ALL ON TABLE public.prospecting_jobs TO authenticated;
GRANT ALL ON TABLE public.prospecting_jobs TO service_role;
GRANT ALL ON TABLE public.nonprofit_prospects TO authenticated;
GRANT ALL ON TABLE public.nonprofit_prospects TO service_role;
