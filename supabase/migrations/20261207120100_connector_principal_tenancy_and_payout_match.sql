-- 20261207120100_connector_principal_tenancy_and_payout_match.sql
--
-- Wave 0 Core Schema Migration (M0.1):
--   1. Add nullable principal_id FK + B-tree indexes + principal-member RLS on
--      integration_connectors, connector_credentials, integration_sync_runs,
--      and integration_field_mappings.
--   2. Create public.connector_email_drops for hashed per-principal / per-nonprofit
--      email ingest tokens with strict admin-only RLS.
--   3. Widen public.financial_transactions match_kind and match_target checks
--      to support 'every_org_payout' and 'grant_tranche'.
--
-- Security posture:
--   * Additive only. No drops of existing tables, columns, or data.
--   * No top-level BEGIN/COMMIT (the migration runner wraps the file).
--   * ENABLE + FORCE ROW LEVEL SECURITY on all touched and created tables.
--   * Born-open grants revoked from PUBLIC and anon.
--   * connector_credentials remains strictly service_role only (no browser-role
--     grants or permissive policies) so encrypted OAuth/API tokens are never
--     exposed to browser sessions.
--   * Every RLS policy uses (select auth.uid()) for initPlan caching and never
--     widens access to rows where principal_id is NULL.
--   * Every foreign key column is backed by an unconditional B-tree index.

-- ---------------------------------------------------------------------------
-- 1. Principal tenancy on connector infrastructure tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.integration_connectors
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

ALTER TABLE public.connector_credentials
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

ALTER TABLE public.integration_sync_runs
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

ALTER TABLE public.integration_field_mappings
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.integration_connectors.principal_id IS
  'Optional stakeholder_principals(id) owner for non-nonprofit or multi-hat principal connectors.';

COMMENT ON COLUMN public.connector_credentials.principal_id IS
  'Optional stakeholder_principals(id) owner for principal-scoped credentials. Table remains service_role only with no browser-role policies.';

COMMENT ON COLUMN public.integration_sync_runs.principal_id IS
  'Optional stakeholder_principals(id) owner mirroring the parent connector principal scope.';

COMMENT ON COLUMN public.integration_field_mappings.principal_id IS
  'Optional stakeholder_principals(id) owner mirroring the parent connector principal scope.';

-- Unconditional B-tree indexes on every new foreign key column.
CREATE INDEX IF NOT EXISTS idx_integration_connectors_principal_id
  ON public.integration_connectors (principal_id);

CREATE INDEX IF NOT EXISTS idx_connector_credentials_principal_id
  ON public.connector_credentials (principal_id);

CREATE INDEX IF NOT EXISTS idx_integration_sync_runs_principal_id
  ON public.integration_sync_runs (principal_id);

CREATE INDEX IF NOT EXISTS idx_integration_field_mappings_principal_id
  ON public.integration_field_mappings (principal_id);

-- Partial unique indexes for principal-scoped provider uniqueness.
CREATE UNIQUE INDEX IF NOT EXISTS idx_integration_connectors_principal_provider
  ON public.integration_connectors (principal_id, provider)
  WHERE principal_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_connector_credentials_principal_provider
  ON public.connector_credentials (principal_id, provider)
  WHERE principal_id IS NOT NULL;

-- Enforce ENABLE + FORCE ROW LEVEL SECURITY and revoke born-open grants.
ALTER TABLE public.integration_connectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_connectors FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.integration_connectors FROM public, anon;

ALTER TABLE public.connector_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connector_credentials FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.connector_credentials FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.connector_credentials TO service_role;

ALTER TABLE public.integration_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_sync_runs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.integration_sync_runs FROM public, anon;

ALTER TABLE public.integration_field_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_field_mappings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.integration_field_mappings FROM public, anon;

-- Additive principal-scoped RLS policies on integration_connectors.
-- Scoped strictly to rows where principal_id IS NOT NULL so existing nonprofit
-- rows are never widened by permissive OR-composition.
DROP POLICY IF EXISTS integration_connectors_principal_select ON public.integration_connectors;
CREATE POLICY integration_connectors_principal_select
  ON public.integration_connectors
  FOR SELECT
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_connectors.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS integration_connectors_principal_insert ON public.integration_connectors;
CREATE POLICY integration_connectors_principal_insert
  ON public.integration_connectors
  FOR INSERT
  TO authenticated
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_connectors.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_connectors_principal_update ON public.integration_connectors;
CREATE POLICY integration_connectors_principal_update
  ON public.integration_connectors
  FOR UPDATE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_connectors.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_connectors.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_connectors_principal_delete ON public.integration_connectors;
CREATE POLICY integration_connectors_principal_delete
  ON public.integration_connectors
  FOR DELETE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_connectors.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

-- Additive principal-scoped RLS policies on integration_sync_runs.
DROP POLICY IF EXISTS integration_sync_runs_principal_select ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_principal_select
  ON public.integration_sync_runs
  FOR SELECT
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_sync_runs.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS integration_sync_runs_principal_insert ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_principal_insert
  ON public.integration_sync_runs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_sync_runs.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_sync_runs_principal_update ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_principal_update
  ON public.integration_sync_runs
  FOR UPDATE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_sync_runs.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_sync_runs.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_sync_runs_principal_delete ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_principal_delete
  ON public.integration_sync_runs
  FOR DELETE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_sync_runs.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

-- Additive principal-scoped RLS policies on integration_field_mappings.
DROP POLICY IF EXISTS integration_field_mappings_principal_select ON public.integration_field_mappings;
CREATE POLICY integration_field_mappings_principal_select
  ON public.integration_field_mappings
  FOR SELECT
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_field_mappings.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS integration_field_mappings_principal_insert ON public.integration_field_mappings;
CREATE POLICY integration_field_mappings_principal_insert
  ON public.integration_field_mappings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_field_mappings.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_field_mappings_principal_update ON public.integration_field_mappings;
CREATE POLICY integration_field_mappings_principal_update
  ON public.integration_field_mappings
  FOR UPDATE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_field_mappings.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_field_mappings.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS integration_field_mappings_principal_delete ON public.integration_field_mappings;
CREATE POLICY integration_field_mappings_principal_delete
  ON public.integration_field_mappings
  FOR DELETE
  TO authenticated
  USING (
    principal_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = integration_field_mappings.principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier IN ('owner', 'admin')
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public.connector_email_drops
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.connector_email_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  principal_id uuid REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE,
  connector_id uuid REFERENCES public.integration_connectors(id) ON DELETE SET NULL,
  tenant_id text NOT NULL
    GENERATED ALWAYS AS (coalesce(nonprofit_id, principal_id::text)) STORED,
  token_hash text NOT NULL UNIQUE
    CONSTRAINT connector_email_drops_token_hash_format
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  token_prefix text NOT NULL
    CONSTRAINT connector_email_drops_token_prefix_length
    CHECK (char_length(btrim(token_prefix)) BETWEEN 4 AND 16),
  drop_kind text NOT NULL DEFAULT 'general'
    CONSTRAINT connector_email_drops_kind_check
    CHECK (drop_kind IN (
      'general',
      'grant_notice',
      'donation_receipt',
      'payout_statement',
      'invoice',
      'board_packet'
    )),
  label text NOT NULL
    CONSTRAINT connector_email_drops_label_length
    CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  allowed_sender_domains text[] NOT NULL DEFAULT '{}'::text[]
    CONSTRAINT connector_email_drops_domains_bounded
    CHECK (cardinality(allowed_sender_domains) <= 32),
  is_active boolean NOT NULL DEFAULT true,
  last_received_at timestamptz,
  received_count integer NOT NULL DEFAULT 0
    CONSTRAINT connector_email_drops_received_count_nonneg
    CHECK (received_count >= 0),
  rotated_at timestamptz,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT connector_email_drops_has_owner
    CHECK (nonprofit_id IS NOT NULL OR principal_id IS NOT NULL)
);

COMMENT ON TABLE public.connector_email_drops IS
  'Hashed per-principal and per-nonprofit email ingest tokens (SHA-256 hex digest only; raw ingest address tokens are never stored). Admin-only RLS for authenticated; inbound webhook resolution runs via service_role.';

CREATE INDEX IF NOT EXISTS idx_connector_email_drops_nonprofit_id
  ON public.connector_email_drops (nonprofit_id);

CREATE INDEX IF NOT EXISTS idx_connector_email_drops_principal_id
  ON public.connector_email_drops (principal_id);

CREATE INDEX IF NOT EXISTS idx_connector_email_drops_connector_id
  ON public.connector_email_drops (connector_id);

CREATE INDEX IF NOT EXISTS idx_connector_email_drops_created_by
  ON public.connector_email_drops (created_by);

CREATE INDEX IF NOT EXISTS idx_connector_email_drops_active_principal
  ON public.connector_email_drops (principal_id, is_active)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS connector_email_drops_touch_updated_at ON public.connector_email_drops;
CREATE TRIGGER connector_email_drops_touch_updated_at
  BEFORE UPDATE ON public.connector_email_drops
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.connector_email_drops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connector_email_drops FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.connector_email_drops FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.connector_email_drops TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.connector_email_drops TO service_role;

DROP POLICY IF EXISTS connector_email_drops_select ON public.connector_email_drops;
CREATE POLICY connector_email_drops_select
  ON public.connector_email_drops
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      (
        principal_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.principal_memberships pm
          WHERE pm.principal_id = connector_email_drops.principal_id
            AND pm.user_id = (SELECT auth.uid())
            AND pm.status = 'active'
            AND pm.deleted_at IS NULL
            AND pm.role_tier IN ('owner', 'admin')
        )
      )
      OR (
        nonprofit_id IS NOT NULL
        AND (
          EXISTS (
            SELECT 1
            FROM public.nonprofit_admins na
            WHERE na.nonprofit_id = connector_email_drops.nonprofit_id
              AND na.user_id = (SELECT auth.uid())
              AND na.status = 'active'
              AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
          )
          OR EXISTS (
            SELECT 1
            FROM public.nonprofits n
            WHERE n.id = connector_email_drops.nonprofit_id
              AND n.owner_id = (SELECT auth.uid())
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS connector_email_drops_insert ON public.connector_email_drops;
CREATE POLICY connector_email_drops_insert
  ON public.connector_email_drops
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND created_by = (SELECT auth.uid())
    AND (
      principal_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.principal_memberships pm
        WHERE pm.principal_id = connector_email_drops.principal_id
          AND pm.user_id = (SELECT auth.uid())
          AND pm.status = 'active'
          AND pm.deleted_at IS NULL
          AND pm.role_tier IN ('owner', 'admin')
      )
    )
    AND (
      nonprofit_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = connector_email_drops.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
          AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1
        FROM public.nonprofits n
        WHERE n.id = connector_email_drops.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS connector_email_drops_update ON public.connector_email_drops;
CREATE POLICY connector_email_drops_update
  ON public.connector_email_drops
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      (
        principal_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.principal_memberships pm
          WHERE pm.principal_id = connector_email_drops.principal_id
            AND pm.user_id = (SELECT auth.uid())
            AND pm.status = 'active'
            AND pm.deleted_at IS NULL
            AND pm.role_tier IN ('owner', 'admin')
        )
      )
      OR (
        nonprofit_id IS NOT NULL
        AND (
          EXISTS (
            SELECT 1
            FROM public.nonprofit_admins na
            WHERE na.nonprofit_id = connector_email_drops.nonprofit_id
              AND na.user_id = (SELECT auth.uid())
              AND na.status = 'active'
              AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
          )
          OR EXISTS (
            SELECT 1
            FROM public.nonprofits n
            WHERE n.id = connector_email_drops.nonprofit_id
              AND n.owner_id = (SELECT auth.uid())
          )
        )
      )
    )
  )
  WITH CHECK (
    (
      principal_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.principal_memberships pm
        WHERE pm.principal_id = connector_email_drops.principal_id
          AND pm.user_id = (SELECT auth.uid())
          AND pm.status = 'active'
          AND pm.deleted_at IS NULL
          AND pm.role_tier IN ('owner', 'admin')
      )
    )
    AND (
      nonprofit_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = connector_email_drops.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
          AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1
        FROM public.nonprofits n
        WHERE n.id = connector_email_drops.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Widen financial_transactions match_kind + match_target checks
-- ---------------------------------------------------------------------------

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS matched_grant_tranche_id uuid;

ALTER TABLE public.financial_transactions
  DROP CONSTRAINT IF EXISTS financial_transactions_match_kind_check;

ALTER TABLE public.financial_transactions
  ADD CONSTRAINT financial_transactions_match_kind_check
  CHECK (
    match_kind IS NULL
    OR match_kind = ANY (
      ARRAY[
        'vendor_invoice'::text,
        'recurring_expense'::text,
        'payroll_period'::text,
        'expense_request'::text,
        'stripe_payout'::text,
        'donation'::text,
        'every_org_payout'::text,
        'grant_tranche'::text
      ]
    )
  );

ALTER TABLE public.financial_transactions
  DROP CONSTRAINT IF EXISTS financial_transactions_match_target_check;

ALTER TABLE public.financial_transactions
  ADD CONSTRAINT financial_transactions_match_target_check
  CHECK (
    (
      match_kind IS NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NULL
    )
    OR (
      match_kind = 'vendor_invoice'::text
      AND matched_vendor_invoice_id IS NOT NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'recurring_expense'::text
      AND matched_recurring_expense_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'payroll_period'::text
      AND matched_payroll_period_start IS NOT NULL
      AND matched_payroll_period_end IS NOT NULL
      AND matched_payroll_period_end >= matched_payroll_period_start
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'expense_request'::text
      AND matched_expense_request_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'stripe_payout'::text
      AND matched_payout_id IS NOT NULL
      AND btrim(matched_payout_id) <> ''
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'donation'::text
      AND matched_donation_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'every_org_payout'::text
      AND matched_payout_id IS NOT NULL
      AND btrim(matched_payout_id) <> ''
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_grant_tranche_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'grant_tranche'::text
      AND matched_grant_tranche_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_grant_tranche_id
  ON public.financial_transactions (matched_grant_tranche_id)
  WHERE matched_grant_tranche_id IS NOT NULL;

COMMENT ON COLUMN public.financial_transactions.match_kind IS
  'Ledger match kind: vendor_invoice | recurring_expense | payroll_period | expense_request | stripe_payout | donation | every_org_payout | grant_tranche. Null means unmatched.';

COMMENT ON COLUMN public.financial_transactions.matched_payout_id IS
  'External payout identifier when match_kind is stripe_payout or every_org_payout.';

COMMENT ON COLUMN public.financial_transactions.matched_grant_tranche_id IS
  'Grant disbursement tranche UUID when match_kind = grant_tranche.';
