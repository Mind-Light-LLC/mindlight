-- Revoke latent anon/authenticated grants on service-role-only tables (DB-6).
--
-- The baseline sets ALTER DEFAULT PRIVILEGES ... GRANT ALL ON TABLES TO anon,
-- authenticated, so every public table is created with full anon/authenticated
-- grants. The tables below are service-role-only ingest/outbox tables: RLS is
-- enabled with ZERO policies (deny-all today), no client (src/) reads them, and
-- the verification + mission-ledger workers reach them with the service-role
-- key (which is unaffected by these revokes). The grants are inert today because
-- RLS denies all rows, but they are one accidental "disable RLS" away from being
-- world-readable/writable. Revoke them so the grant is not lurking.
--
-- Left untouched on purpose: verification_attestations, nonprofit_trust_signals,
-- and verification_signing_keys, which intentionally expose public-select
-- policies for the trust display and attestation-signature verification.
--
-- REVOKE is idempotent and non-destructive (no data loss, no schema change).

REVOKE ALL ON TABLE public.webhook_outbox                 FROM anon, authenticated;
REVOKE ALL ON TABLE public.nonprofits_bmf_raw             FROM anon, authenticated;
REVOKE ALL ON TABLE public.nonprofits_pub78_raw           FROM anon, authenticated;
REVOKE ALL ON TABLE public.nonprofits_auto_revocation_raw FROM anon, authenticated;
REVOKE ALL ON TABLE public.nonprofits_bmf_changes         FROM anon, authenticated;
REVOKE ALL ON TABLE public.verification_ingest_jobs       FROM anon, authenticated;
