-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFIED NONPROFIT GRAPH — supersession authority for trust-signal facets
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Replaces recompute_trust_signals_for() so the `good_standing` and
-- `tax_deductible` facets honor the auto-revocation attestation's authority.
--
-- Background: the ingest worker's markPreviousAsSuperseded (in
-- verification-ingest-worker/finalize.ts) now retires the stale irs.bmf
-- irs.in_good_standing (and, for revoked EINs, irs.tax_deductible) rows when
-- an irs.auto_rev claim lands for an EIN. But the BMF feed refreshes monthly
-- and still lists auto-revoked orgs as STATUS 01 in good standing, so a BMF
-- finalize re-inserts an active irs.in_good_standing row for a revoked EIN.
-- The v1 facets used a plain bool_or across every active row with no source
-- precedence, so that re-insert restored `good_standing = true` (and
-- `tax_deductible = true`) for an org the auto-revocation list says is revoked
-- — the bug in reverse, on a monthly cadence.
--
-- This migration adds an explicit precedence rule inside the facet
-- projection: when an active irs.auto_rev irs.in_good_standing attestation with
-- claim_value.status = 'auto_revoked' exists for an EIN, both `good_standing`
-- and `tax_deductible` are forced to false, regardless of any other active
-- in_good_standing / tax_deductible claim. The facet therefore reflects the
-- authoritative revocation the moment it lands and stays stable across monthly
-- BMF refreshes. Pub 78 remains the authoritative POSITIVE deductibility
-- source (its presence still sets the facet true via the bool_or); the
-- auto_rev revocation is the only signal that can override it to false, so a
-- stale BMF- or Pub-78-derived copy can no longer outvote the revocation. A
-- reinstated org (claim_value.status = 'in_good_standing', source =
-- 'irs.auto_rev') does NOT trip the override and re-asserts good standing.
-- ═══════════════════════════════════════════════════════════════════════════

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
        'tax_deductible',
          -- An auto-revoked org loses its exempt status, so it is no longer
          -- tax-deductible even if a stale BMF- or Pub-78-derived copy survives
          -- (the authoritative Pub 78 eventually withdraws it; the BMF copy is a
          -- fallback that must not outvote the revocation).
          CASE
            WHEN bool_or(va.claim_type = 'irs.in_good_standing'
                         AND va.source = 'irs.auto_rev'
                         AND COALESCE(va.claim_value->>'status', '') = 'auto_revoked')
            THEN false
            ELSE bool_or(va.claim_type = 'irs.tax_deductible')
          END,
        'good_standing',
          -- The auto-revocation attestation is authoritative for standing: a
          -- revoked org is NOT in good standing even when a monthly BMF refresh
          -- has re-asserted STATUS 01. Without this precedence the bool_or
          -- below would resurrect "in good standing" from the stale BMF row.
          CASE
            WHEN bool_or(va.claim_type = 'irs.in_good_standing'
                         AND va.source = 'irs.auto_rev'
                         AND COALESCE(va.claim_value->>'status', '') = 'auto_revoked')
            THEN false
            ELSE bool_or(va.claim_type = 'irs.in_good_standing'
                         AND COALESCE(va.claim_value->>'status', '') = 'in_good_standing')
          END,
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

-- Re-affirm the service_role-only EXECUTE posture established by
-- 20260518022403_verification_function_hardening.sql. CREATE OR REPLACE
-- preserves existing grants, but we restate them so this migration is
-- self-describing and survives any future grant reset.
REVOKE EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) TO service_role;
