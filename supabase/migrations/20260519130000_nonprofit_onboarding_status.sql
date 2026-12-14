-- Phase 3 — nonprofit onboarding lifecycle status.
--
-- Single source of truth for where a nonprofit row sits in the onboarding
-- lifecycle, replacing the scattered owner_id / is_pending_claim checks. Every
-- creation path stamps this via deriveOnboardingStatus() in nonprofit-api.
--
-- The pre-nonprofit 'prospect' stage lives in nonprofit_prospects.status, not
-- here — a prospect is not yet a nonprofit row.

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS onboarding_status text NOT NULL DEFAULT 'listed';

-- Backfill existing rows from the legacy claim signals.
UPDATE public.nonprofits
   SET onboarding_status = CASE
     WHEN owner_id IS NOT NULL THEN 'claimed'
     WHEN is_pending_claim IS TRUE THEN 'claim_pending'
     ELSE 'listed'
   END
 WHERE onboarding_status = 'listed';

ALTER TABLE public.nonprofits
  DROP CONSTRAINT IF EXISTS nonprofits_onboarding_status_check;
ALTER TABLE public.nonprofits
  ADD CONSTRAINT nonprofits_onboarding_status_check
    CHECK (onboarding_status IN ('listed', 'claim_pending', 'claimed'));

CREATE INDEX IF NOT EXISTS idx_nonprofits_onboarding_status
  ON public.nonprofits (onboarding_status);

COMMENT ON COLUMN public.nonprofits.onboarding_status IS
  'Onboarding lifecycle: listed (directory listing, unclaimed) -> claim_pending (claim under review) -> claimed (owned workspace). Canonical lifecycle field; supersedes ad-hoc owner_id / is_pending_claim checks.';
