-- 20261207120200_universal_crm_orgs_credits_pledges_merge.sql
--
-- Wave 0 Core Schema Migration (M0.2):
--   Universal CRM organizations, constituent affiliations, hard/soft donation
--   credits (with matching-gift parent links), CRM pledges and installments,
--   immutable merge audit log, and a SECURITY INVOKER constituent rollups view.
--
-- Tables and views created (additive only):
--   1. public.crm_organizations
--   2. public.crm_affiliations
--   3. public.donation_credits
--   4. public.crm_pledges
--   5. public.crm_pledge_installments
--   6. public.crm_merge_audit
--   7. public.crm_constituent_rollups (SECURITY INVOKER view)
--
-- Schema facts (verified live):
--   * public.nonprofits.id is text, so every nonprofit_id FK is text.
--   * public.crm_contacts.id, public.donations.id, public.pledges.id,
--     public.integration_connectors.id, public.integration_sync_runs.id,
--     and public.stakeholder_principals.id are uuid.
--
-- Security posture:
--   * Additive only. No drops of existing tables or columns.
--   * No top-level BEGIN/COMMIT (the migration runner wraps the file).
--   * ENABLE + FORCE ROW LEVEL SECURITY on all six tables.
--   * Born-open grants revoked from PUBLIC, anon, authenticated, service_role
--     before explicit minimal grants are issued.
--   * Every RLS policy uses (select auth.uid()) for initPlan caching and checks
--     active nonprofit membership (or nonprofit admin for crm_merge_audit writes).
--   * Every foreign key column is backed by an unconditional B-tree index.
--   * crm_constituent_rollups is WITH (security_invoker = true) so every query
--     runs under the caller's RLS on the underlying CRM and donation tables.

-- ---------------------------------------------------------------------------
-- 1. public.crm_organizations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.crm_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  name text NOT NULL
    CONSTRAINT crm_organizations_name_length
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 240),
  organization_kind text NOT NULL DEFAULT 'other'
    CONSTRAINT crm_organizations_kind_check
    CHECK (organization_kind IN (
      'foundation',
      'corporation',
      'daf_sponsor',
      'government',
      'nonprofit',
      'faith_group',
      'civic_group',
      'other'
    )),
  ein text
    CONSTRAINT crm_organizations_ein_format
    CHECK (ein IS NULL OR ein ~ '^[0-9]{2}-?[0-9]{7}$'),
  website text
    CONSTRAINT crm_organizations_website_length
    CHECK (website IS NULL OR char_length(website) <= 512),
  email text
    CONSTRAINT crm_organizations_email_length
    CHECK (email IS NULL OR char_length(email) <= 320),
  phone text
    CONSTRAINT crm_organizations_phone_length
    CHECK (phone IS NULL OR char_length(phone) <= 40),
  address_line1 text,
  address_line2 text,
  address_city text,
  address_state text,
  address_zip text,
  address_country text,
  parent_organization_id uuid REFERENCES public.crm_organizations(id) ON DELETE SET NULL,
  linked_principal_id uuid REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL,
  connector_id uuid REFERENCES public.integration_connectors(id) ON DELETE SET NULL,
  last_sync_run_id uuid REFERENCES public.integration_sync_runs(id) ON DELETE SET NULL,
  external_id text,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  notes_summary text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT crm_organizations_no_self_parent
    CHECK (parent_organization_id IS NULL OR parent_organization_id <> id)
);

COMMENT ON TABLE public.crm_organizations IS
  'Institutional CRM constituents (foundations, corporations, DAF sponsors, government agencies, partner nonprofits) scoped to a nonprofit workspace.';

CREATE INDEX IF NOT EXISTS idx_crm_organizations_nonprofit_id
  ON public.crm_organizations (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_parent_organization_id
  ON public.crm_organizations (parent_organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_linked_principal_id
  ON public.crm_organizations (linked_principal_id);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_connector_id
  ON public.crm_organizations (connector_id);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_last_sync_run_id
  ON public.crm_organizations (last_sync_run_id);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_created_by
  ON public.crm_organizations (created_by);
CREATE INDEX IF NOT EXISTS idx_crm_organizations_nonprofit_name
  ON public.crm_organizations (nonprofit_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_organizations_connector_external_id
  ON public.crm_organizations (nonprofit_id, connector_id, external_id)
  WHERE connector_id IS NOT NULL AND external_id IS NOT NULL AND deleted_at IS NULL;

DROP TRIGGER IF EXISTS crm_organizations_touch_updated_at ON public.crm_organizations;
CREATE TRIGGER crm_organizations_touch_updated_at
  BEFORE UPDATE ON public.crm_organizations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.crm_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_organizations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.crm_organizations FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_organizations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_organizations TO service_role;

DROP POLICY IF EXISTS crm_organizations_select ON public.crm_organizations;
CREATE POLICY crm_organizations_select
  ON public.crm_organizations
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_organizations.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_organizations.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_organizations.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_organizations_insert ON public.crm_organizations;
CREATE POLICY crm_organizations_insert
  ON public.crm_organizations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_organizations.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_organizations.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_organizations.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_organizations_update ON public.crm_organizations;
CREATE POLICY crm_organizations_update
  ON public.crm_organizations
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_organizations.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_organizations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_organizations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_organizations.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_organizations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_organizations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS crm_organizations_delete ON public.crm_organizations;
CREATE POLICY crm_organizations_delete
  ON public.crm_organizations
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_organizations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
        AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_organizations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public.crm_affiliations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.crm_affiliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  crm_contact_id uuid NOT NULL REFERENCES public.crm_contacts(id) ON DELETE CASCADE,
  crm_organization_id uuid NOT NULL REFERENCES public.crm_organizations(id) ON DELETE CASCADE,
  role_title text
    CONSTRAINT crm_affiliations_role_title_length
    CHECK (role_title IS NULL OR char_length(role_title) <= 160),
  affiliation_kind text NOT NULL DEFAULT 'employee'
    CONSTRAINT crm_affiliations_kind_check
    CHECK (affiliation_kind IN (
      'employee',
      'board_member',
      'program_officer',
      'daf_advisor',
      'executive',
      'volunteer',
      'trustee',
      'other'
    )),
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active'
    CONSTRAINT crm_affiliations_status_check
    CHECK (status IN ('active', 'former')),
  start_date date,
  end_date date,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT crm_affiliations_date_order_check
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

COMMENT ON TABLE public.crm_affiliations IS
  'Relationships connecting individual crm_contacts to institutional crm_organizations (employment, board seats, DAF advisory, program officers).';

CREATE INDEX IF NOT EXISTS idx_crm_affiliations_nonprofit_id
  ON public.crm_affiliations (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_crm_affiliations_crm_contact_id
  ON public.crm_affiliations (crm_contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_affiliations_crm_organization_id
  ON public.crm_affiliations (crm_organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_affiliations_created_by
  ON public.crm_affiliations (created_by);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_affiliations_active_unique
  ON public.crm_affiliations (nonprofit_id, crm_contact_id, crm_organization_id, affiliation_kind)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS crm_affiliations_touch_updated_at ON public.crm_affiliations;
CREATE TRIGGER crm_affiliations_touch_updated_at
  BEFORE UPDATE ON public.crm_affiliations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.crm_affiliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_affiliations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.crm_affiliations FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_affiliations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_affiliations TO service_role;

DROP POLICY IF EXISTS crm_affiliations_select ON public.crm_affiliations;
CREATE POLICY crm_affiliations_select
  ON public.crm_affiliations
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_affiliations.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_affiliations.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_affiliations.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_affiliations_insert ON public.crm_affiliations;
CREATE POLICY crm_affiliations_insert
  ON public.crm_affiliations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_affiliations.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_affiliations.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_affiliations.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_affiliations_update ON public.crm_affiliations;
CREATE POLICY crm_affiliations_update
  ON public.crm_affiliations
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_affiliations.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_affiliations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_affiliations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_affiliations.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_affiliations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_affiliations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS crm_affiliations_delete ON public.crm_affiliations;
CREATE POLICY crm_affiliations_delete
  ON public.crm_affiliations
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_affiliations.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
        AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_affiliations.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 3. public.donation_credits (hard/soft credit + match_parent_donation_id)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.donation_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  donation_id uuid NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  credit_type text NOT NULL
    CONSTRAINT donation_credits_type_check
    CHECK (credit_type IN ('hard', 'soft')),
  credit_reason text NOT NULL DEFAULT 'direct'
    CONSTRAINT donation_credits_reason_check
    CHECK (credit_reason IN (
      'direct',
      'daf_advisor',
      'employer_match',
      'household',
      'solicitor',
      'tribute',
      'board_influence',
      'other'
    )),
  crm_contact_id uuid REFERENCES public.crm_contacts(id) ON DELETE SET NULL,
  crm_organization_id uuid REFERENCES public.crm_organizations(id) ON DELETE SET NULL,
  match_parent_donation_id uuid REFERENCES public.donations(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL
    CONSTRAINT donation_credits_amount_nonneg
    CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'USD'
    CONSTRAINT donation_credits_currency_format
    CHECK (currency ~ '^[A-Z]{3}$'),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT donation_credits_has_recipient
    CHECK (crm_contact_id IS NOT NULL OR crm_organization_id IS NOT NULL),
  CONSTRAINT donation_credits_no_self_match
    CHECK (match_parent_donation_id IS NULL OR match_parent_donation_id <> donation_id)
);

COMMENT ON TABLE public.donation_credits IS
  'Canonical hard and soft credit attribution for donations, including employer matching gift lineage via match_parent_donation_id.';

CREATE INDEX IF NOT EXISTS idx_donation_credits_nonprofit_id
  ON public.donation_credits (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_donation_credits_donation_id
  ON public.donation_credits (donation_id);
CREATE INDEX IF NOT EXISTS idx_donation_credits_crm_contact_id
  ON public.donation_credits (crm_contact_id);
CREATE INDEX IF NOT EXISTS idx_donation_credits_crm_organization_id
  ON public.donation_credits (crm_organization_id);
CREATE INDEX IF NOT EXISTS idx_donation_credits_match_parent_donation_id
  ON public.donation_credits (match_parent_donation_id);
CREATE INDEX IF NOT EXISTS idx_donation_credits_created_by
  ON public.donation_credits (created_by);

DROP TRIGGER IF EXISTS donation_credits_touch_updated_at ON public.donation_credits;
CREATE TRIGGER donation_credits_touch_updated_at
  BEFORE UPDATE ON public.donation_credits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.donation_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_credits FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.donation_credits FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.donation_credits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.donation_credits TO service_role;

DROP POLICY IF EXISTS donation_credits_select ON public.donation_credits;
CREATE POLICY donation_credits_select
  ON public.donation_credits
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = donation_credits.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = donation_credits.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = donation_credits.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS donation_credits_insert ON public.donation_credits;
CREATE POLICY donation_credits_insert
  ON public.donation_credits
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = donation_credits.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = donation_credits.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = donation_credits.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS donation_credits_update ON public.donation_credits;
CREATE POLICY donation_credits_update
  ON public.donation_credits
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = donation_credits.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = donation_credits.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = donation_credits.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = donation_credits.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = donation_credits.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = donation_credits.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS donation_credits_delete ON public.donation_credits;
CREATE POLICY donation_credits_delete
  ON public.donation_credits
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = donation_credits.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
        AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = donation_credits.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. public.crm_pledges
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.crm_pledges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  crm_contact_id uuid REFERENCES public.crm_contacts(id) ON DELETE SET NULL,
  crm_organization_id uuid REFERENCES public.crm_organizations(id) ON DELETE SET NULL,
  legacy_pledge_id uuid REFERENCES public.pledges(id) ON DELETE SET NULL,
  pledge_title text
    CONSTRAINT crm_pledges_title_length
    CHECK (pledge_title IS NULL OR char_length(btrim(pledge_title)) <= 200),
  total_amount numeric(12,2) NOT NULL
    CONSTRAINT crm_pledges_total_amount_pos
    CHECK (total_amount > 0),
  currency text NOT NULL DEFAULT 'USD'
    CONSTRAINT crm_pledges_currency_format
    CHECK (currency ~ '^[A-Z]{3}$'),
  pledged_date date NOT NULL DEFAULT current_date,
  expected_fulfillment_date date,
  status text NOT NULL DEFAULT 'active'
    CONSTRAINT crm_pledges_status_check
    CHECK (status IN (
      'draft',
      'active',
      'partially_fulfilled',
      'fulfilled',
      'written_off',
      'cancelled'
    )),
  fund_name text,
  campaign_name text,
  appeal_name text,
  restriction_type text NOT NULL DEFAULT 'unrestricted'
    CONSTRAINT crm_pledges_restriction_check
    CHECK (restriction_type IN (
      'unrestricted',
      'temporarily_restricted',
      'permanently_restricted'
    )),
  is_conditional boolean NOT NULL DEFAULT false,
  condition_notes text,
  connector_id uuid REFERENCES public.integration_connectors(id) ON DELETE SET NULL,
  last_sync_run_id uuid REFERENCES public.integration_sync_runs(id) ON DELETE SET NULL,
  external_id text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT crm_pledges_has_donor
    CHECK (crm_contact_id IS NOT NULL OR crm_organization_id IS NOT NULL)
);

COMMENT ON TABLE public.crm_pledges IS
  'Universal CRM pledge commitments supporting individual crm_contacts and institutional crm_organizations.';

CREATE INDEX IF NOT EXISTS idx_crm_pledges_nonprofit_id
  ON public.crm_pledges (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_crm_contact_id
  ON public.crm_pledges (crm_contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_crm_organization_id
  ON public.crm_pledges (crm_organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_legacy_pledge_id
  ON public.crm_pledges (legacy_pledge_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_connector_id
  ON public.crm_pledges (connector_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_last_sync_run_id
  ON public.crm_pledges (last_sync_run_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledges_created_by
  ON public.crm_pledges (created_by);

DROP TRIGGER IF EXISTS crm_pledges_touch_updated_at ON public.crm_pledges;
CREATE TRIGGER crm_pledges_touch_updated_at
  BEFORE UPDATE ON public.crm_pledges
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.crm_pledges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_pledges FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.crm_pledges FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_pledges TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_pledges TO service_role;

DROP POLICY IF EXISTS crm_pledges_select ON public.crm_pledges;
CREATE POLICY crm_pledges_select
  ON public.crm_pledges
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_pledges.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_pledges.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_pledges.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_pledges_insert ON public.crm_pledges;
CREATE POLICY crm_pledges_insert
  ON public.crm_pledges
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_pledges.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_pledges.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_pledges.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_pledges_update ON public.crm_pledges;
CREATE POLICY crm_pledges_update
  ON public.crm_pledges
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_pledges.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledges.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledges.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_pledges.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledges.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledges.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS crm_pledges_delete ON public.crm_pledges;
CREATE POLICY crm_pledges_delete
  ON public.crm_pledges
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledges.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
        AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledges.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 5. public.crm_pledge_installments
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.crm_pledge_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  crm_pledge_id uuid NOT NULL REFERENCES public.crm_pledges(id) ON DELETE CASCADE,
  sequence_number integer NOT NULL
    CONSTRAINT crm_pledge_installments_seq_pos
    CHECK (sequence_number >= 1),
  due_date date NOT NULL,
  scheduled_amount numeric(12,2) NOT NULL
    CONSTRAINT crm_pledge_installments_scheduled_pos
    CHECK (scheduled_amount > 0),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0
    CONSTRAINT crm_pledge_installments_paid_nonneg
    CHECK (paid_amount >= 0),
  status text NOT NULL DEFAULT 'scheduled'
    CONSTRAINT crm_pledge_installments_status_check
    CHECK (status IN (
      'scheduled',
      'due',
      'partially_paid',
      'paid',
      'overdue',
      'written_off',
      'cancelled'
    )),
  paid_at timestamptz,
  matched_donation_id uuid REFERENCES public.donations(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT crm_pledge_installments_pledge_seq_unique
    UNIQUE (crm_pledge_id, sequence_number)
);

COMMENT ON TABLE public.crm_pledge_installments IS
  'Installment payment schedule for crm_pledges with optional reconciliation link to public.donations.';

CREATE INDEX IF NOT EXISTS idx_crm_pledge_installments_nonprofit_id
  ON public.crm_pledge_installments (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledge_installments_crm_pledge_id
  ON public.crm_pledge_installments (crm_pledge_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledge_installments_matched_donation_id
  ON public.crm_pledge_installments (matched_donation_id);
CREATE INDEX IF NOT EXISTS idx_crm_pledge_installments_nonprofit_due_status
  ON public.crm_pledge_installments (nonprofit_id, due_date, status);

DROP TRIGGER IF EXISTS crm_pledge_installments_touch_updated_at ON public.crm_pledge_installments;
CREATE TRIGGER crm_pledge_installments_touch_updated_at
  BEFORE UPDATE ON public.crm_pledge_installments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.crm_pledge_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_pledge_installments FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.crm_pledge_installments FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_pledge_installments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_pledge_installments TO service_role;

DROP POLICY IF EXISTS crm_pledge_installments_select ON public.crm_pledge_installments;
CREATE POLICY crm_pledge_installments_select
  ON public.crm_pledge_installments
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_pledge_installments.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_pledge_installments.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_pledge_installments.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_pledge_installments_insert ON public.crm_pledge_installments;
CREATE POLICY crm_pledge_installments_insert
  ON public.crm_pledge_installments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_pledge_installments.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_pledge_installments.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_pledge_installments.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_pledge_installments_update ON public.crm_pledge_installments;
CREATE POLICY crm_pledge_installments_update
  ON public.crm_pledge_installments
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_pledge_installments.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledge_installments.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledge_installments.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.nonprofit_id = crm_pledge_installments.nonprofit_id
        AND nt.profile_id = (SELECT auth.uid())
        AND nt.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledge_installments.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledge_installments.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS crm_pledge_installments_delete ON public.crm_pledge_installments;
CREATE POLICY crm_pledge_installments_delete
  ON public.crm_pledge_installments
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_admins na
      WHERE na.nonprofit_id = crm_pledge_installments.nonprofit_id
        AND na.user_id = (SELECT auth.uid())
        AND na.status = 'active'
        AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.nonprofits n
      WHERE n.id = crm_pledge_installments.nonprofit_id
        AND n.owner_id = (SELECT auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 6. public.crm_merge_audit (append-only deduplication provenance)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.crm_merge_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id text NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  entity_kind text NOT NULL
    CONSTRAINT crm_merge_audit_entity_kind_check
    CHECK (entity_kind IN ('contact', 'organization')),
  survivor_contact_id uuid REFERENCES public.crm_contacts(id) ON DELETE SET NULL,
  merged_contact_id uuid REFERENCES public.crm_contacts(id) ON DELETE SET NULL,
  survivor_organization_id uuid REFERENCES public.crm_organizations(id) ON DELETE SET NULL,
  merged_organization_id uuid REFERENCES public.crm_organizations(id) ON DELETE SET NULL,
  merge_reason text NOT NULL
    CONSTRAINT crm_merge_audit_reason_length
    CHECK (char_length(btrim(merge_reason)) BETWEEN 1 AND 500),
  field_resolutions jsonb NOT NULL DEFAULT '{}'::jsonb,
  reassigned_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  merged_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  merged_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  merged_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT crm_merge_audit_entity_pair_check
    CHECK (
      (
        entity_kind = 'contact'
        AND survivor_contact_id IS NOT NULL
        AND merged_contact_id IS NOT NULL
        AND survivor_contact_id <> merged_contact_id
        AND survivor_organization_id IS NULL
        AND merged_organization_id IS NULL
      )
      OR (
        entity_kind = 'organization'
        AND survivor_organization_id IS NOT NULL
        AND merged_organization_id IS NOT NULL
        AND survivor_organization_id <> merged_organization_id
        AND survivor_contact_id IS NULL
        AND merged_contact_id IS NULL
      )
    )
);

COMMENT ON TABLE public.crm_merge_audit IS
  'Immutable audit log of CRM contact and organization merges with field resolution provenance and pre-merge snapshots. Append-only for authenticated nonprofit admins.';

CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_nonprofit_id
  ON public.crm_merge_audit (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_survivor_contact_id
  ON public.crm_merge_audit (survivor_contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_merged_contact_id
  ON public.crm_merge_audit (merged_contact_id);
CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_survivor_organization_id
  ON public.crm_merge_audit (survivor_organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_merged_organization_id
  ON public.crm_merge_audit (merged_organization_id);
CREATE INDEX IF NOT EXISTS idx_crm_merge_audit_merged_by
  ON public.crm_merge_audit (merged_by);

DROP TRIGGER IF EXISTS crm_merge_audit_touch_updated_at ON public.crm_merge_audit;
CREATE TRIGGER crm_merge_audit_touch_updated_at
  BEFORE UPDATE ON public.crm_merge_audit
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.crm_merge_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_merge_audit FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.crm_merge_audit FROM public, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.crm_merge_audit TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.crm_merge_audit TO service_role;

DROP POLICY IF EXISTS crm_merge_audit_select ON public.crm_merge_audit;
CREATE POLICY crm_merge_audit_select
  ON public.crm_merge_audit
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = crm_merge_audit.nonprofit_id
          AND nt.profile_id = (SELECT auth.uid())
          AND nt.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_merge_audit.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_merge_audit.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS crm_merge_audit_insert ON public.crm_merge_audit;
CREATE POLICY crm_merge_audit_insert
  ON public.crm_merge_audit
  FOR INSERT
  TO authenticated
  WITH CHECK (
    deleted_at IS NULL
    AND merged_by = (SELECT auth.uid())
    AND (
      EXISTS (
        SELECT 1 FROM public.nonprofit_admins na
        WHERE na.nonprofit_id = crm_merge_audit.nonprofit_id
          AND na.user_id = (SELECT auth.uid())
          AND na.status = 'active'
          AND lower(coalesce(na.role, '')) IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1 FROM public.nonprofits n
        WHERE n.id = crm_merge_audit.nonprofit_id
          AND n.owner_id = (SELECT auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 7. public.crm_constituent_rollups (SECURITY INVOKER view)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.crm_constituent_rollups
WITH (security_invoker = true) AS
WITH direct_gifts AS (
  SELECT
    d.nonprofit_id,
    d.crm_contact_id,
    count(*)::integer AS direct_gift_count,
    coalesce(sum(d.amount), 0)::numeric(14,2) AS direct_hard_total,
    max(d.amount)::numeric(14,2) AS largest_gift_amount,
    min(coalesce(d.received_date, (d.created_at AT TIME ZONE 'utc')::date)) AS first_gift_date,
    max(coalesce(d.received_date, (d.created_at AT TIME ZONE 'utc')::date)) AS last_gift_date
  FROM public.donations d
  WHERE d.crm_contact_id IS NOT NULL
    AND d.status = 'completed'
  GROUP BY d.nonprofit_id, d.crm_contact_id
),
credit_totals AS (
  SELECT
    dc.nonprofit_id,
    dc.crm_contact_id,
    coalesce(sum(dc.amount) FILTER (WHERE dc.credit_type = 'hard'), 0)::numeric(14,2) AS ledger_hard_credit_total,
    coalesce(sum(dc.amount) FILTER (WHERE dc.credit_type = 'soft'), 0)::numeric(14,2) AS soft_credit_total,
    count(*) FILTER (WHERE dc.credit_type = 'soft')::integer AS soft_credit_count
  FROM public.donation_credits dc
  WHERE dc.crm_contact_id IS NOT NULL
    AND dc.deleted_at IS NULL
  GROUP BY dc.nonprofit_id, dc.crm_contact_id
),
pledge_totals AS (
  SELECT
    p.nonprofit_id,
    p.crm_contact_id,
    coalesce(sum(p.total_amount), 0)::numeric(14,2) AS active_pledge_total,
    coalesce(sum(inst.paid_amount), 0)::numeric(14,2) AS pledge_paid_total,
    greatest(
      coalesce(sum(p.total_amount), 0) - coalesce(sum(inst.paid_amount), 0),
      0
    )::numeric(14,2) AS open_pledge_balance
  FROM public.crm_pledges p
  LEFT JOIN (
    SELECT
      i.crm_pledge_id,
      sum(i.paid_amount) AS paid_amount
    FROM public.crm_pledge_installments i
    WHERE i.deleted_at IS NULL
      AND i.status NOT IN ('cancelled', 'written_off')
    GROUP BY i.crm_pledge_id
  ) inst ON inst.crm_pledge_id = p.id
  WHERE p.crm_contact_id IS NOT NULL
    AND p.deleted_at IS NULL
    AND p.status IN ('active', 'partially_fulfilled')
  GROUP BY p.nonprofit_id, p.crm_contact_id
),
affiliation_summary AS (
  SELECT
    a.nonprofit_id,
    a.crm_contact_id,
    count(*)::integer AS active_affiliation_count,
    (array_agg(a.crm_organization_id ORDER BY a.is_primary DESC, a.created_at ASC))[1] AS primary_organization_id
  FROM public.crm_affiliations a
  WHERE a.deleted_at IS NULL
    AND a.status = 'active'
  GROUP BY a.nonprofit_id, a.crm_contact_id
)
SELECT
  c.nonprofit_id,
  c.id AS crm_contact_id,
  c.first_name,
  c.last_name,
  c.email,
  c.entity_type,
  coalesce(dg.direct_gift_count, 0) AS direct_gift_count,
  coalesce(dg.direct_hard_total, 0)::numeric(14,2) AS direct_hard_total,
  coalesce(ct.ledger_hard_credit_total, 0)::numeric(14,2) AS ledger_hard_credit_total,
  coalesce(ct.soft_credit_total, 0)::numeric(14,2) AS soft_credit_total,
  coalesce(ct.soft_credit_count, 0) AS soft_credit_count,
  (coalesce(dg.direct_hard_total, 0) + coalesce(ct.soft_credit_total, 0))::numeric(14,2) AS combined_influence_total,
  dg.largest_gift_amount,
  dg.first_gift_date,
  dg.last_gift_date,
  coalesce(pt.active_pledge_total, 0)::numeric(14,2) AS active_pledge_total,
  coalesce(pt.pledge_paid_total, 0)::numeric(14,2) AS pledge_paid_total,
  coalesce(pt.open_pledge_balance, 0)::numeric(14,2) AS open_pledge_balance,
  coalesce(aff.active_affiliation_count, 0) AS active_affiliation_count,
  aff.primary_organization_id
FROM public.crm_contacts c
LEFT JOIN direct_gifts dg
  ON dg.nonprofit_id = c.nonprofit_id AND dg.crm_contact_id = c.id
LEFT JOIN credit_totals ct
  ON ct.nonprofit_id = c.nonprofit_id AND ct.crm_contact_id = c.id
LEFT JOIN pledge_totals pt
  ON pt.nonprofit_id = c.nonprofit_id AND pt.crm_contact_id = c.id
LEFT JOIN affiliation_summary aff
  ON aff.nonprofit_id = c.nonprofit_id AND aff.crm_contact_id = c.id;

COMMENT ON VIEW public.crm_constituent_rollups IS
  'Per-constituent giving, hard/soft credit, pledge balance, and organization affiliation rollups. SECURITY INVOKER so every query enforces the caller RLS on underlying tables.';

REVOKE ALL ON public.crm_constituent_rollups FROM public, anon;
GRANT SELECT ON public.crm_constituent_rollups TO authenticated, service_role;
