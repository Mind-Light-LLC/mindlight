-- Security deep dive 2026-06-12, PAY-5: donate-public (and now the stripe-api donation
-- paths) select nonprofits.allow_donations, but the column is MISSING on the live database
-- (it exists in baseline.sql with DEFAULT true, yet was never added to the already-existing
-- prod table). The PostgREST select therefore errored and every public donation failed closed
-- and silently.
--
-- Reconcile the drift: ensure the column exists everywhere and defaults to FALSE, matching the
-- locked donations-off / verification-gated launch posture (an org can receive donations only
-- once it is explicitly switched on AND verified -- see _shared/donationEligibility.ts).
--
-- Baseline declares the column DEFAULT true; we override the default to false here so that a
-- fresh CI database (which replays baseline) and prod (which gets the column added below) both
-- end at false. ADD COLUMN ... DEFAULT false also sets every existing prod row to false in one
-- metadata-only operation (no row rewrite, no trigger fire).

ALTER TABLE public.nonprofits ADD COLUMN IF NOT EXISTS allow_donations boolean DEFAULT false;
ALTER TABLE public.nonprofits ALTER COLUMN allow_donations SET DEFAULT false;
