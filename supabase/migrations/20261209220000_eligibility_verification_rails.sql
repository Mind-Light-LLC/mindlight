-- Additive migration: Phil Verify-Once Eligibility Rails (D-2026-12-05a / multi_stakeholder_orchestration_v1)
-- Zero raw PII, pay stubs, SSNs, or bank rows are stored in these tables.
-- Born-open guard: revokes ALL privileges from anon and PUBLIC immediately on creation.

CREATE TABLE IF NOT EXISTS public.eligibility_verification_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  beneficiary_principal_id uuid REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL,
  requesting_nonprofit_id text,
  tenant_id text NOT NULL GENERATED ALWAYS AS (COALESCE(requesting_nonprofit_id, beneficiary_principal_id::text, 'unscoped')) STORED,
  program_label text NOT NULL,
  requested_claims text[] NOT NULL DEFAULT ARRAY['income_fpl_band', 'residency_state_zip']::text[],
  trigger_mode text NOT NULL CHECK (trigger_mode IN ('beneficiary_phil', 'nonprofit_phil')),
  delivery_channel text NOT NULL CHECK (delivery_channel IN ('sms', 'imessage', 'link_preview')),
  phone_last4 text,
  status text NOT NULL DEFAULT 'pending_phone'
    CHECK (status IN ('pending_phone', 'consented', 'verified', 'expired', 'revoked')),
  consent_recorded_at timestamptz,
  verified_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.verified_eligibility_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES public.eligibility_verification_sessions(id) ON DELETE SET NULL,
  beneficiary_principal_id uuid REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (COALESCE(beneficiary_principal_id::text, 'unscoped')) STORED,
  claim_type text NOT NULL
    CHECK (claim_type IN ('income_fpl_band', 'residency_state_zip', 'household_size', 'employment_active')),
  claim_value text NOT NULL,
  source_provider text NOT NULL
    CHECK (source_provider IN ('argyle_payroll', 'pinwheel_payroll', 'plaid_income', 'persona_residency', 'sandbox_demo')),
  provenance_receipt_hash text NOT NULL,
  signature_hex text NOT NULL,
  zero_pii_attestation boolean NOT NULL DEFAULT true CHECK (zero_pii_attestation = true),
  verified_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.beneficiary_consent_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  beneficiary_principal_id uuid REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE,
  claim_id uuid NOT NULL REFERENCES public.verified_eligibility_claims(id) ON DELETE CASCADE,
  recipient_nonprofit_id text NOT NULL,
  tenant_id text NOT NULL GENERATED ALWAYS AS (recipient_nonprofit_id) STORED,
  program_label text NOT NULL,
  granted_via text NOT NULL
    CHECK (granted_via IN ('phone_approval_link', 'beneficiary_phil', 'mcp_agent_consented')),
  receipt_hash text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_elig_sessions_beneficiary
  ON public.eligibility_verification_sessions (beneficiary_principal_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_elig_sessions_nonprofit
  ON public.eligibility_verification_sessions (requesting_nonprofit_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_verified_claims_beneficiary
  ON public.verified_eligibility_claims (beneficiary_principal_id, expires_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_consent_grants_recipient
  ON public.beneficiary_consent_grants (recipient_nonprofit_id, status, expires_at DESC);

-- Born-open revocation (SEC-01 / SEC-02)
REVOKE ALL ON TABLE public.eligibility_verification_sessions FROM anon, PUBLIC;
REVOKE ALL ON TABLE public.verified_eligibility_claims FROM anon, PUBLIC;
REVOKE ALL ON TABLE public.beneficiary_consent_grants FROM anon, PUBLIC;

GRANT SELECT, INSERT, UPDATE ON TABLE public.eligibility_verification_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.verified_eligibility_claims TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.beneficiary_consent_grants TO authenticated;

ALTER TABLE public.eligibility_verification_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verified_eligibility_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beneficiary_consent_grants ENABLE ROW LEVEL SECURITY;

-- RLS: eligibility_verification_sessions
CREATE POLICY elig_sessions_select ON public.eligibility_verification_sessions
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      created_by = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.principal_memberships pm
        WHERE pm.principal_id = eligibility_verification_sessions.beneficiary_principal_id
          AND pm.user_id = (SELECT auth.uid())
          AND pm.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = eligibility_verification_sessions.requesting_nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = eligibility_verification_sessions.requesting_nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = eligibility_verification_sessions.requesting_nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY elig_sessions_insert ON public.eligibility_verification_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid())
    AND (
      EXISTS (
        SELECT 1 FROM public.principal_memberships pm
        WHERE pm.principal_id = eligibility_verification_sessions.beneficiary_principal_id
          AND pm.user_id = (SELECT auth.uid())
          AND pm.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = eligibility_verification_sessions.requesting_nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = eligibility_verification_sessions.requesting_nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = eligibility_verification_sessions.requesting_nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY elig_sessions_update ON public.eligibility_verification_sessions
  FOR UPDATE TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      created_by = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.principal_memberships pm
        WHERE pm.principal_id = eligibility_verification_sessions.beneficiary_principal_id
          AND pm.user_id = (SELECT auth.uid())
          AND pm.status = 'active'
      )
    )
  );

-- RLS: verified_eligibility_claims
CREATE POLICY verified_claims_select ON public.verified_eligibility_claims
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = verified_eligibility_claims.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
    OR EXISTS (
      SELECT 1
      FROM public.beneficiary_consent_grants bcg
      WHERE bcg.claim_id = verified_eligibility_claims.id
        AND bcg.status = 'active'
        AND bcg.revoked_at IS NULL
        AND bcg.expires_at > now()
        AND (
          EXISTS (
            SELECT 1 FROM public.nonprofit_team nt
            WHERE nt.nonprofit_id = bcg.recipient_nonprofit_id
              AND nt.profile_id = (SELECT auth.uid())
              AND nt.status = 'active'
          )
          OR EXISTS (
            SELECT 1 FROM public.nonprofit_admins na
            WHERE na.nonprofit_id = bcg.recipient_nonprofit_id
              AND na.user_id = (SELECT auth.uid())
              AND na.status = 'active'
          )
          OR EXISTS (
            SELECT 1 FROM public.nonprofits n
            WHERE n.id = bcg.recipient_nonprofit_id
              AND n.owner_id = (SELECT auth.uid())
          )
        )
    )
  );

CREATE POLICY verified_claims_insert ON public.verified_eligibility_claims
  FOR INSERT TO authenticated
  WITH CHECK (
    zero_pii_attestation = true
    AND EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = verified_eligibility_claims.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
  );

CREATE POLICY verified_claims_update ON public.verified_eligibility_claims
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = verified_eligibility_claims.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
  );

-- RLS: beneficiary_consent_grants
CREATE POLICY consent_grants_select ON public.beneficiary_consent_grants
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = beneficiary_consent_grants.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
    OR (
      status = 'active'
      AND revoked_at IS NULL
      AND (
        EXISTS (
          SELECT 1 FROM public.nonprofit_team nt
          WHERE nt.nonprofit_id = beneficiary_consent_grants.recipient_nonprofit_id
            AND nt.profile_id = (SELECT auth.uid())
            AND nt.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofit_admins na
          WHERE na.nonprofit_id = beneficiary_consent_grants.recipient_nonprofit_id
            AND na.user_id = (SELECT auth.uid())
            AND na.status = 'active'
        )
        OR EXISTS (
          SELECT 1 FROM public.nonprofits n
          WHERE n.id = beneficiary_consent_grants.recipient_nonprofit_id
            AND n.owner_id = (SELECT auth.uid())
        )
      )
    )
  );

CREATE POLICY consent_grants_insert ON public.beneficiary_consent_grants
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = beneficiary_consent_grants.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
  );

CREATE POLICY consent_grants_update ON public.beneficiary_consent_grants
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.principal_memberships pm
      WHERE pm.principal_id = beneficiary_consent_grants.beneficiary_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
    )
  );
