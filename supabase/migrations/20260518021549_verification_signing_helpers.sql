-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFIED NONPROFIT GRAPH — SIGNING-KEY HELPERS
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Small SECURITY DEFINER wrappers in the public schema so that the Vault
-- functions for managing the attestation signing private key can be reached
-- via supabase-js .rpc() (which only sees the `public` schema by default
-- without API schema configuration changes).
--
-- Both wrappers are locked to the `service_role` only. PUBLIC (anon /
-- authenticated) cannot execute them — this matches the security posture
-- where only Edge functions, never browser clients, ever touch the private
-- signing key material.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Create a new signing secret in Vault.
--    Returns the uuid of the newly created vault.secrets row.
CREATE OR REPLACE FUNCTION public.create_verification_signing_secret(
  p_secret      text,
  p_secret_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'vault', 'public'
AS $$
DECLARE
  v_id uuid;
BEGIN
  v_id := vault.create_secret(
    p_secret,
    p_secret_name,
    'Verified Nonprofit Graph attestation signing key (Ed25519 PKCS8 base64).'
  );
  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_verification_signing_secret(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_verification_signing_secret(text, text) FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.create_verification_signing_secret(text, text) TO service_role;
COMMENT ON FUNCTION public.create_verification_signing_secret(text, text) IS
  'service_role-only wrapper around vault.create_secret for verification signing keys.';

-- 2. Fetch the active signing secret (decrypted) for use by Edge functions.
--    Returns one row with the decrypted private key and the key_id metadata,
--    or zero rows if no active key is configured.
CREATE OR REPLACE FUNCTION public.get_active_verification_signing_secret()
RETURNS TABLE (key_id text, public_key text, private_key text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'vault', 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    k.id,
    k.public_key,
    ds.decrypted_secret
  FROM public.verification_signing_keys k
  JOIN vault.decrypted_secrets ds ON ds.id = k.vault_secret_id
  WHERE k.status = 'active'
  LIMIT 1;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_active_verification_signing_secret() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_active_verification_signing_secret() FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.get_active_verification_signing_secret() TO service_role;
COMMENT ON FUNCTION public.get_active_verification_signing_secret() IS
  'service_role-only wrapper that returns (key_id, public_key, private_key) for the active signing key. Called by Edge functions at cold-start; result should be cached for the lifetime of the worker.';
