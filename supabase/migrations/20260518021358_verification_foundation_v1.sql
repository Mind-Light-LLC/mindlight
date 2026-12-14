-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFIED NONPROFIT GRAPH — FOUNDATION v1
-- ═══════════════════════════════════════════════════════════════════════════
--
-- This migration is the data foundation for the cryptographically-attested
-- verified nonprofit graph that becomes Mind Light's primary moat. It is
-- intentionally one atomic migration so partial state cannot leak into
-- production.
--
-- What lands here (no edge functions yet — those ship separately):
--
--   1. Raw mirror tables for three public IRS feeds (BMF, Pub 78, Auto-Rev)
--   2. A change-event log so we keep a time-series of meaningful changes
--      without storing every monthly snapshot
--   3. An append-only, cryptographically-signed attestation ledger
--   4. A cached "trust signals" read model that drives map markers, badges,
--      and the agent-facing API
--   5. Signing-key metadata (public keys public; private keys live in
--      Supabase Vault and are read only by Edge functions via service role)
--   6. A worker queue table for chunked ingestion
--   7. A storage bucket for staged IRS feed files
--
-- NONE of these tables drive production UI yet. The existing `is_verified`
-- boolean on `public.nonprofits` is still authoritative until the UI
-- transitions in a follow-up PR. This migration is safe to ship dark.
--
-- Rollback: every object created here is new. Reversal is `DROP TABLE` and
-- `DROP FUNCTION` for the named objects below. No existing data is mutated
-- destructively (the only `ALTER` is an idempotent `ADD COLUMN IF NOT EXISTS`
-- of a generated column on `public.nonprofits`).
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────────────
-- 0. EXTENSIONS (already installed in prod; declared for clarity / freshness)
-- ───────────────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- Note: pgsodium, vault, pg_cron, pg_net are managed extensions and are
-- already installed at the project level — re-declaring them is unnecessary
-- and on managed Supabase can fail. They are listed in the migration header
-- comment for operator awareness, not re-created here.

-- ───────────────────────────────────────────────────────────────────────────
-- 1. RAW SOURCE MIRRORS
--    Latest snapshot only. Older snapshots are removed after change-event
--    emission (see `nonprofits_bmf_changes`) to keep raw storage bounded.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofits_bmf_raw (
  ein               text NOT NULL,
  -- Normalized EIN (digits only, 9 chars when valid). Identical generated
  -- column expression as `public.nonprofits.ein_norm` so joins are trivial.
  ein_norm          text GENERATED ALWAYS AS (regexp_replace(COALESCE(ein, ''), '\D', '', 'g')) STORED,
  snapshot_date     date NOT NULL,
  legal_name        text,
  street            text,
  city              text,
  state             text,
  zip               text,
  ntee_code         text,
  classification    text,
  ruling_date       date,
  deductibility     text,
  status            text,
  affiliation       text,
  organization_type text,
  filing_req        text,
  payload           jsonb NOT NULL,
  ingested_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ein_norm, snapshot_date)
);
CREATE INDEX IF NOT EXISTS idx_bmf_raw_state    ON public.nonprofits_bmf_raw (state);
CREATE INDEX IF NOT EXISTS idx_bmf_raw_snapshot ON public.nonprofits_bmf_raw (snapshot_date DESC);
COMMENT ON TABLE public.nonprofits_bmf_raw IS
  'Verified Nonprofit Graph v1 — mirror of IRS Exempt Organizations Business Master File (https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf). Latest snapshot only; meaningful changes are emitted to nonprofits_bmf_changes before stale rows are pruned.';

CREATE TABLE IF NOT EXISTS public.nonprofits_pub78_raw (
  ein           text NOT NULL,
  ein_norm      text GENERATED ALWAYS AS (regexp_replace(COALESCE(ein, ''), '\D', '', 'g')) STORED,
  snapshot_date date NOT NULL,
  legal_name    text,
  city          text,
  state         text,
  country       text,
  deductibility text,
  payload       jsonb NOT NULL,
  ingested_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ein_norm, snapshot_date)
);
CREATE INDEX IF NOT EXISTS idx_pub78_raw_snapshot ON public.nonprofits_pub78_raw (snapshot_date DESC);
COMMENT ON TABLE public.nonprofits_pub78_raw IS
  'Verified Nonprofit Graph v1 — IRS Publication 78 cumulative list (https://apps.irs.gov/app/eos/). Presence in latest snapshot = currently eligible to receive tax-deductible contributions.';

CREATE TABLE IF NOT EXISTS public.nonprofits_auto_revocation_raw (
  ein                      text NOT NULL,
  ein_norm                 text GENERATED ALWAYS AS (regexp_replace(COALESCE(ein, ''), '\D', '', 'g')) STORED,
  snapshot_date            date NOT NULL,
  legal_name               text,
  revocation_date          date,
  revocation_posting_date  date,
  reinstatement_date       date,
  exemption_reinstated     boolean,
  payload                  jsonb NOT NULL,
  ingested_at              timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ein_norm, snapshot_date)
);
CREATE INDEX IF NOT EXISTS idx_auto_rev_raw_snapshot ON public.nonprofits_auto_revocation_raw (snapshot_date DESC);
COMMENT ON TABLE public.nonprofits_auto_revocation_raw IS
  'Verified Nonprofit Graph v1 — IRS Automatic Revocation of Exemption List. Presence = lost 501(c)(3) status. Absence (from join) = in good standing.';

-- ───────────────────────────────────────────────────────────────────────────
-- 2. CHANGE-EVENT LOG
--    Append-only time-series of meaningful field changes. Lets us answer
--    "when did this org lose status?" without keeping every monthly snapshot.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofits_bmf_changes (
  id           bigserial PRIMARY KEY,
  ein_norm     text NOT NULL,
  changed_at   timestamptz NOT NULL DEFAULT now(),
  source       text NOT NULL,
  change_type  text NOT NULL,
  before_value jsonb,
  after_value  jsonb,
  CONSTRAINT nonprofits_bmf_changes_source_check
    CHECK (source IN ('bmf', 'pub78', 'auto_rev')),
  CONSTRAINT nonprofits_bmf_changes_change_type_check
    CHECK (change_type IN (
      'added',
      'removed',
      'status_changed',
      'address_changed',
      'name_changed',
      'deductibility_changed',
      'revoked',
      'reinstated',
      'other'
    ))
);
CREATE INDEX IF NOT EXISTS idx_bmf_changes_ein  ON public.nonprofits_bmf_changes (ein_norm, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_bmf_changes_when ON public.nonprofits_bmf_changes (changed_at DESC);
COMMENT ON TABLE public.nonprofits_bmf_changes IS
  'Append-only time-series of meaningful changes detected when comparing the new IRS snapshot to the previous one. Drives "when did X happen" queries and surfaces alerts (e.g. a nonprofit on Mind Light just appeared on the auto-revocation list).';

-- ───────────────────────────────────────────────────────────────────────────
-- 3. ATTESTATION LEDGER
--    Append-only. Each row is a single signed claim about a single nonprofit
--    from a single source. The "current truth" is the set of rows where
--    status = 'active' for a given (ein_norm, claim_type).
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.verification_attestations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- nonprofit_id is nullable because an attestation can describe an EIN that
  -- is not (yet) in Mind Light's `nonprofits` table — e.g. an agent queries
  -- the verification API for an EIN we have never onboarded. The attestation
  -- still stands on its own; the FK is a join convenience.
  nonprofit_id    text REFERENCES public.nonprofits(id) ON DELETE SET NULL,
  ein_norm        text NOT NULL,
  claim_type      text NOT NULL,
  claim_value     jsonb NOT NULL,
  source          text NOT NULL,
  source_version  text,
  source_url      text,
  status          text NOT NULL DEFAULT 'active',
  checked_at      timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz,
  signature       text NOT NULL,
  signing_key_id  text NOT NULL,
  signed_at       timestamptz NOT NULL DEFAULT now(),
  superseded_by   uuid REFERENCES public.verification_attestations(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verification_attestations_status_check
    CHECK (status IN ('active', 'superseded', 'revoked')),
  CONSTRAINT verification_attestations_claim_type_check
    CHECK (claim_type IN (
      -- IRS-derived
      'irs.exists',
      'irs.tax_deductible',
      'irs.in_good_standing',
      'irs.form_990_filed',
      -- State charity registrations
      'state.registered',
      -- Mind Light internal verification
      'identity.officer_verified',
      'identity.payment_active',
      -- Third-party endorsements
      'endorsement.candid_seal',
      'endorsement.charity_navigator'
    ))
);
CREATE INDEX IF NOT EXISTS idx_att_ein_active
  ON public.verification_attestations (ein_norm, claim_type)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_att_nonprofit_active
  ON public.verification_attestations (nonprofit_id)
  WHERE status = 'active' AND nonprofit_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_att_expires
  ON public.verification_attestations (expires_at)
  WHERE status = 'active' AND expires_at IS NOT NULL;
COMMENT ON TABLE public.verification_attestations IS
  'Append-only ledger of every verified claim Mind Light has made about a nonprofit. Each row is cryptographically signed with the active key in public.verification_signing_keys. Public is allowed to SELECT active rows for transparency (this is the source of truth for /verify/{ein}).';

-- ───────────────────────────────────────────────────────────────────────────
-- 4. TRUST SIGNALS CACHE
--    Read-optimized projection. Re-computed by recompute_trust_signals_for()
--    after any attestation change affecting a nonprofit_id.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_trust_signals (
  nonprofit_id    text PRIMARY KEY REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  ein_norm        text NOT NULL,
  trust_tier      smallint NOT NULL,
  facets          jsonb NOT NULL DEFAULT '{}'::jsonb,
  attestation_ids uuid[] NOT NULL DEFAULT '{}',
  computed_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nonprofit_trust_signals_tier_range CHECK (trust_tier BETWEEN 0 AND 4)
);
CREATE INDEX IF NOT EXISTS idx_trust_signals_tier ON public.nonprofit_trust_signals (trust_tier DESC);
CREATE INDEX IF NOT EXISTS idx_trust_signals_ein  ON public.nonprofit_trust_signals (ein_norm);
COMMENT ON TABLE public.nonprofit_trust_signals IS
  'Cached, public-readable trust signals per nonprofit. UI (map markers, profile pages, agent API) reads from here, not from raw attestations. Tier ranges: 0=Listed, 1=Active, 2=Transparent, 3=Operated, 4=Endorsed. Recomputed by recompute_trust_signals_for().';

-- ───────────────────────────────────────────────────────────────────────────
-- 5. SIGNING-KEY METADATA
--    Public keys live here (anyone can verify a signature). Private keys live
--    in vault.secrets and are loaded by Edge functions via service role only.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.verification_signing_keys (
  id              text PRIMARY KEY,
  algorithm       text NOT NULL DEFAULT 'ed25519',
  public_key      text NOT NULL,
  vault_secret_id uuid NOT NULL,
  status          text NOT NULL DEFAULT 'active',
  created_at      timestamptz NOT NULL DEFAULT now(),
  retired_at      timestamptz,
  CONSTRAINT verification_signing_keys_status_check CHECK (status IN ('active', 'retired')),
  CONSTRAINT verification_signing_keys_algorithm_check CHECK (algorithm IN ('ed25519'))
);
CREATE UNIQUE INDEX IF NOT EXISTS verification_signing_keys_active_uniq
  ON public.verification_signing_keys ((1))
  WHERE status = 'active';
COMMENT ON TABLE public.verification_signing_keys IS
  'Public-key metadata for verifying attestations. Exactly one row may have status = ''active'' at a time. Rotate by inserting a new active row + setting the old row to retired. Private keys are stored exclusively in vault.secrets (referenced by vault_secret_id).';

-- ───────────────────────────────────────────────────────────────────────────
-- 6. INGEST JOBS QUEUE
--    Worker pattern matches existing nonprofit_enrichment_jobs convention.
--    Workers are stateless Edge functions; durable progress lives here.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.verification_ingest_jobs (
  id             bigserial PRIMARY KEY,
  source         text NOT NULL,
  snapshot_date  date NOT NULL,
  storage_paths  text[] NOT NULL,
  status         text NOT NULL DEFAULT 'queued',
  rows_ingested  bigint NOT NULL DEFAULT 0,
  cursor         jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message  text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  started_at     timestamptz,
  completed_at   timestamptz,
  CONSTRAINT verification_ingest_jobs_source_check
    CHECK (source IN ('bmf', 'pub78', 'auto_rev')),
  CONSTRAINT verification_ingest_jobs_status_check
    CHECK (status IN ('queued', 'running', 'completed', 'failed'))
);
CREATE INDEX IF NOT EXISTS idx_ingest_jobs_queued
  ON public.verification_ingest_jobs (status, created_at)
  WHERE status IN ('queued', 'running');
COMMENT ON TABLE public.verification_ingest_jobs IS
  'Durable cursor + status for chunked IRS feed ingestion. Worker Edge functions (bmf-ingest-worker etc.) pick the oldest queued/running job and process one chunk per invocation, updating cursor and rows_ingested.';

-- ───────────────────────────────────────────────────────────────────────────
-- 7. BACKFILL ein_norm ON EXISTING NONPROFITS
--    Idempotent: ADD COLUMN IF NOT EXISTS + generated column.
--    Partial index only covers valid 9-digit EINs (saves space; ~79% of rows).
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS ein_norm text
  GENERATED ALWAYS AS (regexp_replace(COALESCE(ein, ''), '\D', '', 'g')) STORED;
CREATE INDEX IF NOT EXISTS idx_nonprofits_ein_norm
  ON public.nonprofits (ein_norm)
  WHERE length(ein_norm) = 9;
COMMENT ON COLUMN public.nonprofits.ein_norm IS
  'Verified Nonprofit Graph v1 — generated digits-only EIN for joins to IRS feeds. Identical expression in nonprofits_bmf_raw, nonprofits_pub78_raw, nonprofits_auto_revocation_raw.';

-- ───────────────────────────────────────────────────────────────────────────
-- 8. STORAGE BUCKET FOR STAGED IRS FEED FILES
--    Private bucket (service-role only). Edge functions download IRS feeds
--    here before chunked ingestion. Old snapshots can be cleaned up after
--    successful ingest + change-event emission.
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'irs-feeds',
  'irs-feeds',
  false,
  524288000, -- 500MB; largest IRS file (Pub 78) is ~50MB raw / ~150MB decompressed
  ARRAY['text/csv', 'application/zip', 'application/octet-stream']
)
ON CONFLICT (id) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────
-- 9. TRUST-TIER COMPUTATION FUNCTION
--    Pure function over a facets jsonb. Codifies the tier ladder so the
--    definition lives in exactly one place. UI also re-derives the tier
--    from facets for visual consistency (but trusts the cached column).
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.compute_trust_tier(p_facets jsonb)
RETURNS smallint
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    -- Tier 0 (Listed): no IRS existence attestation yet
    WHEN COALESCE((p_facets->>'irs_exists')::boolean, false) IS NOT TRUE THEN 0::smallint
    -- Tier 1 (Active): IRS exists but missing deductibility or good standing
    WHEN COALESCE((p_facets->>'tax_deductible')::boolean, false) IS NOT TRUE THEN 1::smallint
    WHEN COALESCE((p_facets->>'good_standing')::boolean, false) IS NOT TRUE THEN 1::smallint
    -- Tier 2 (Transparent): also has recent 990 OR state registration
    WHEN COALESCE((p_facets->>'recent_990_filed')::boolean, false) IS NOT TRUE
      AND COALESCE(jsonb_array_length(p_facets->'states_registered'), 0) = 0
      THEN 1::smallint
    -- Tier 3 (Operated): also has officer-claimed workspace + payment rails active
    WHEN COALESCE((p_facets->>'officer_verified')::boolean, false) IS NOT TRUE
      OR COALESCE((p_facets->>'payment_active')::boolean, false) IS NOT TRUE
      THEN 2::smallint
    -- Tier 4 (Endorsed): also has at least one third-party endorsement
    WHEN COALESCE(jsonb_array_length(p_facets->'endorsements'), 0) > 0
      THEN 4::smallint
    ELSE 3::smallint
  END;
$$;
COMMENT ON FUNCTION public.compute_trust_tier(jsonb) IS
  'Codifies the verified nonprofit graph tier ladder. Single source of truth for tier classification.';

-- ───────────────────────────────────────────────────────────────────────────
-- 10. RECOMPUTE FUNCTION
--     Bulk upsert of nonprofit_trust_signals rows for a set of nonprofit_ids.
--     Called by Edge functions after ingest jobs complete (passing affected
--     IDs) or with NULL to recompute every nonprofit (full rebuild).
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.recompute_trust_signals_for(p_nonprofit_ids text[])
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count int := 0;
BEGIN
  INSERT INTO public.nonprofit_trust_signals
    (nonprofit_id, ein_norm, trust_tier, facets, attestation_ids, computed_at)
  SELECT
    n.id,
    n.ein_norm,
    public.compute_trust_tier(computed.facets),
    computed.facets,
    computed.attestation_ids,
    now()
  FROM public.nonprofits n
  CROSS JOIN LATERAL (
    SELECT
      jsonb_build_object(
        'irs_exists',        bool_or(va.claim_type = 'irs.exists'),
        'tax_deductible',    bool_or(va.claim_type = 'irs.tax_deductible'),
        'good_standing',     bool_or(va.claim_type = 'irs.in_good_standing'
                               AND COALESCE(va.claim_value->>'status', '') = 'in_good_standing'),
        'recent_990_filed',  bool_or(va.claim_type = 'irs.form_990_filed'),
        'states_registered', COALESCE(
          jsonb_agg(DISTINCT va.claim_value->>'state')
            FILTER (WHERE va.claim_type = 'state.registered' AND va.claim_value->>'state' IS NOT NULL),
          '[]'::jsonb
        ),
        'officer_verified',  bool_or(va.claim_type = 'identity.officer_verified'),
        'payment_active',    bool_or(va.claim_type = 'identity.payment_active'),
        'endorsements',      COALESCE(
          jsonb_agg(DISTINCT va.source)
            FILTER (WHERE va.claim_type LIKE 'endorsement.%'),
          '[]'::jsonb
        ),
        'last_verified_at',  max(va.checked_at)
      ) AS facets,
      COALESCE(array_agg(va.id) FILTER (WHERE va.id IS NOT NULL), '{}'::uuid[]) AS attestation_ids
    FROM public.verification_attestations va
    WHERE va.ein_norm = n.ein_norm
      AND va.status = 'active'
  ) computed
  WHERE
    (p_nonprofit_ids IS NULL OR n.id = ANY(p_nonprofit_ids))
    AND length(COALESCE(n.ein_norm, '')) = 9
  ON CONFLICT (nonprofit_id) DO UPDATE SET
    trust_tier      = EXCLUDED.trust_tier,
    facets          = EXCLUDED.facets,
    attestation_ids = EXCLUDED.attestation_ids,
    computed_at     = EXCLUDED.computed_at;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
COMMENT ON FUNCTION public.recompute_trust_signals_for(text[]) IS
  'Bulk recompute trust signals. Pass NULL to recompute all nonprofits with valid EINs (full rebuild); pass an array of nonprofit_ids to recompute only affected rows after an ingest job completes.';

-- ───────────────────────────────────────────────────────────────────────────
-- 11. ROW-LEVEL SECURITY
--     - Raw mirrors + ingest jobs + change log: service-role only (no public)
--     - Attestations: public can SELECT active rows (transparency)
--     - Trust signals: public can SELECT (drives map / badges)
--     - Signing keys: public can SELECT (needed to verify signatures)
--     - All writes are service-role only (no INSERT/UPDATE/DELETE policies)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofits_bmf_raw              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofits_pub78_raw            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofits_auto_revocation_raw  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofits_bmf_changes          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_attestations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_trust_signals         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_signing_keys       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_ingest_jobs        ENABLE ROW LEVEL SECURITY;

-- Public-readable: attestations (active only), trust signals, signing keys (active only)
DROP POLICY IF EXISTS "verification_attestations_public_select_active"
  ON public.verification_attestations;
CREATE POLICY "verification_attestations_public_select_active"
  ON public.verification_attestations FOR SELECT
  USING (status = 'active');

DROP POLICY IF EXISTS "nonprofit_trust_signals_public_select"
  ON public.nonprofit_trust_signals;
CREATE POLICY "nonprofit_trust_signals_public_select"
  ON public.nonprofit_trust_signals FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "verification_signing_keys_public_select_active"
  ON public.verification_signing_keys;
CREATE POLICY "verification_signing_keys_public_select_active"
  ON public.verification_signing_keys FOR SELECT
  USING (status = 'active');

-- Note: nonprofits_bmf_raw / pub78 / auto_rev / changes / ingest_jobs intentionally
-- have NO policies. With RLS enabled and no policies, only service-role bypasses
-- RLS. This is the desired posture — operators / Edge functions read these via
-- service role; clients never see raw IRS rows.
