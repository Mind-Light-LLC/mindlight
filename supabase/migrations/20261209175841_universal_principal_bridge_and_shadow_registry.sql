-- 20261209175841_universal_principal_bridge_and_shadow_registry.sql
--
-- Allocated by: npm run migrations:new -- universal_principal_bridge_and_shadow_registry
--
-- WHY THIS EXISTS.
-- Wave 1 Cell 1A of the Universal Principal Bridge and Shadow Registry
-- (D-2026-12-05a, D-2026-12-06a, dark-gated per D-2026-10-06a).
--
--   1. Bridges public.nonprofits (224,992 rows on production) to
--      public.stakeholder_principals via a nullable indexed principal_id FK and
--      an on-demand single-organization SECURITY INVOKER helper
--      public.ensure_nonprofit_principal(text). Zero top-level UPDATE backfill
--      is executed across public.nonprofits.
--   2. Extends public.stakeholder_principals with verification_tier
--      ('unclaimed_shadow' | 'claimed_unverified' | 'verified_ein_domain'),
--      legal_name, jurisdiction_code, vetting_snapshot, partial uniqueness on
--      active linked_nonprofit_id, and partial indexes on active ein and domain
--      so counterparty organizations can exist as unclaimed_shadow stubs prior
--      to claiming.
--   3. Adds nullable indexed principal FK columns to Wave 1 network and
--      workspace tables:
--        * public.data_room_access_grants.requester_principal_id
--        * public.warm_intro_threads.sender_principal_id
--        * public.warm_intro_threads.target_principal_id
--        * public.workspace_pages.principal_id
--        * public.workspace_workflow_placements.principal_id
--   4. Adds SECURITY INVOKER multi-hat membership predicate
--      public.is_active_principal_hat(uuid, text[]) reading only the caller's
--      active public.principal_memberships rows for (select auth.uid()).
--
-- Security posture:
--   * Additive only (verdict: additive, holds: false). No drops of tables,
--     columns, constraints, or indexes. No top-level transaction control.
--   * Zero SECURITY DEFINER functions created; both helpers are SECURITY INVOKER
--     with born-open PUBLIC and anon EXECUTE revoked.
--   * Browser authenticated callers cannot self-mint verification_tier =
--     'verified_ein_domain' or mutate vetting_snapshot directly.

-- ---------------------------------------------------------------------------
-- 1. Universal principal bridge on public.nonprofits (zero bulk backfill)
-- ---------------------------------------------------------------------------

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.nonprofits.principal_id IS
  'Lazily populated link to public.stakeholder_principals(id) via public.ensure_nonprofit_principal(text). Never bulk-backfilled across directory rows.';

CREATE INDEX IF NOT EXISTS idx_nonprofits_principal_id
  ON public.nonprofits (principal_id);

-- ---------------------------------------------------------------------------
-- 2. Shadow registry & verification columns on public.stakeholder_principals
-- ---------------------------------------------------------------------------

ALTER TABLE public.stakeholder_principals
  ADD COLUMN IF NOT EXISTS verification_tier text NOT NULL DEFAULT 'claimed_unverified'
    CONSTRAINT stakeholder_principals_verification_tier_check
    CHECK (verification_tier IN ('unclaimed_shadow', 'claimed_unverified', 'verified_ein_domain'));

ALTER TABLE public.stakeholder_principals
  ADD COLUMN IF NOT EXISTS legal_name text
    CONSTRAINT stakeholder_principals_legal_name_length
    CHECK (legal_name IS NULL OR char_length(btrim(legal_name)) <= 240);

ALTER TABLE public.stakeholder_principals
  ADD COLUMN IF NOT EXISTS jurisdiction_code text NOT NULL DEFAULT 'US-CA'
    CONSTRAINT stakeholder_principals_jurisdiction_length
    CHECK (char_length(btrim(jurisdiction_code)) BETWEEN 2 AND 32);

ALTER TABLE public.stakeholder_principals
  ADD COLUMN IF NOT EXISTS vetting_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
    CONSTRAINT stakeholder_principals_vetting_object_check
    CHECK (jsonb_typeof(vetting_snapshot) = 'object');

COMMENT ON COLUMN public.stakeholder_principals.verification_tier IS
  'Trust state of the principal: unclaimed_shadow (counterparty stub), claimed_unverified (user-created), or verified_ein_domain (vetted).';

COMMENT ON COLUMN public.stakeholder_principals.legal_name IS
  'Optional official registered entity name up to 240 characters.';

COMMENT ON COLUMN public.stakeholder_principals.jurisdiction_code IS
  'Governing jurisdiction pack code (defaults to US-CA).';

COMMENT ON COLUMN public.stakeholder_principals.vetting_snapshot IS
  'Server-managed JSON object capturing EIN/domain verification provenance.';

CREATE UNIQUE INDEX IF NOT EXISTS idx_stakeholder_principals_active_linked_nonprofit
  ON public.stakeholder_principals (linked_nonprofit_id)
  WHERE linked_nonprofit_id IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_stakeholder_principals_active_ein
  ON public.stakeholder_principals (ein)
  WHERE ein IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_stakeholder_principals_active_domain
  ON public.stakeholder_principals (domain)
  WHERE domain IS NOT NULL AND deleted_at IS NULL;

-- Allow principal admins to edit legal_name and jurisdiction_code alongside
-- existing display fields while keeping verification_tier and vetting_snapshot
-- non-updatable by direct authenticated UPDATE.
GRANT UPDATE (display_name, slug, ein, domain, metadata, legal_name, jurisdiction_code)
  ON TABLE public.stakeholder_principals TO authenticated;

DROP POLICY IF EXISTS stakeholder_principals_select ON public.stakeholder_principals;
CREATE POLICY stakeholder_principals_select
  ON public.stakeholder_principals
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      public.is_principal_member(id)
      OR created_by = (SELECT auth.uid())
      OR (
        linked_nonprofit_id IS NOT NULL
        AND public.stakeholder_is_nonprofit_member(linked_nonprofit_id)
      )
      OR (
        verification_tier = 'unclaimed_shadow'
        AND principal_kind IN ('nonprofit', 'foundation', 'corporate')
      )
      OR EXISTS (
        SELECT 1
        FROM public.bilateral_workspace_grants g
        WHERE g.grantee_principal_id = stakeholder_principals.id
          AND g.status IN ('pending', 'active')
          AND g.deleted_at IS NULL
          AND public.stakeholder_is_nonprofit_member(g.grantor_nonprofit_id)
      )
    )
  );

DROP POLICY IF EXISTS stakeholder_principals_insert ON public.stakeholder_principals;
CREATE POLICY stakeholder_principals_insert
  ON public.stakeholder_principals
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid())
    AND verification_tier IN ('unclaimed_shadow', 'claimed_unverified')
    AND vetting_snapshot = '{}'::jsonb
    AND (
      (
        verification_tier = 'unclaimed_shadow'
        AND linked_nonprofit_id IS NULL
        AND principal_kind IN ('nonprofit', 'foundation', 'corporate')
      )
      OR (
        verification_tier = 'claimed_unverified'
        AND (
          linked_nonprofit_id IS NULL
          OR public.stakeholder_is_nonprofit_admin(linked_nonprofit_id)
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Nullable indexed principal FKs on Wave 1 network & workspace tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.data_room_access_grants
  ADD COLUMN IF NOT EXISTS requester_principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.data_room_access_grants.requester_principal_id IS
  'Optional stakeholder_principals(id) identity of the requesting foundation, corporate, or nonprofit principal.';

CREATE INDEX IF NOT EXISTS idx_data_room_access_grants_requester_principal_id
  ON public.data_room_access_grants (requester_principal_id);

ALTER TABLE public.warm_intro_threads
  ADD COLUMN IF NOT EXISTS sender_principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL;

ALTER TABLE public.warm_intro_threads
  ADD COLUMN IF NOT EXISTS target_principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.warm_intro_threads.sender_principal_id IS
  'Optional stakeholder_principals(id) identity of the sending principal.';

COMMENT ON COLUMN public.warm_intro_threads.target_principal_id IS
  'Optional stakeholder_principals(id) identity (shadow or claimed) of the recipient organization.';

CREATE INDEX IF NOT EXISTS idx_warm_intro_threads_sender_principal_id
  ON public.warm_intro_threads (sender_principal_id);

CREATE INDEX IF NOT EXISTS idx_warm_intro_threads_target_principal_id
  ON public.warm_intro_threads (target_principal_id);

ALTER TABLE public.workspace_pages
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.workspace_pages.principal_id IS
  'Optional stakeholder_principals(id) scope for multi-hat principal workspace pages.';

CREATE INDEX IF NOT EXISTS idx_workspace_pages_principal_id
  ON public.workspace_pages (principal_id);

ALTER TABLE public.workspace_workflow_placements
  ADD COLUMN IF NOT EXISTS principal_id uuid
    REFERENCES public.stakeholder_principals(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.workspace_workflow_placements.principal_id IS
  'Optional stakeholder_principals(id) scope for multi-hat principal card placements.';

CREATE INDEX IF NOT EXISTS idx_workspace_workflow_placements_principal_id
  ON public.workspace_workflow_placements (principal_id);

-- ---------------------------------------------------------------------------
-- 4. SECURITY INVOKER multi-hat & lazy nonprofit-bridge helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_principal_hat(
  p_principal_id uuid,
  p_allowed_tiers text[] DEFAULT ARRAY['owner', 'admin', 'approver', 'member', 'observer']
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    p_principal_id IS NOT NULL
    AND p_allowed_tiers IS NOT NULL
    AND COALESCE(cardinality(p_allowed_tiers), 0) > 0
    AND EXISTS (
      SELECT 1
      FROM public.principal_memberships pm
      WHERE pm.principal_id = p_principal_id
        AND pm.user_id = (SELECT auth.uid())
        AND pm.status = 'active'
        AND pm.deleted_at IS NULL
        AND pm.role_tier = ANY(p_allowed_tiers)
    );
$$;

REVOKE ALL ON FUNCTION public.is_active_principal_hat(uuid, text[])
  FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_principal_hat(uuid, text[])
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.ensure_nonprofit_principal(p_nonprofit_id text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_service boolean := COALESCE((SELECT auth.role()), '') = 'service_role';
  v_org_id text := btrim(COALESCE(p_nonprofit_id, ''));
  v_principal_id uuid;
  v_org_name text;
  v_ein text;
  v_jurisdiction text;
  v_display_name text;
  v_legal_name text;
  v_clean_ein text;
  v_clean_jurisdiction text;
  v_seeded boolean := false;
BEGIN
  IF char_length(v_org_id) = 0 THEN
    RAISE EXCEPTION 'ensure_nonprofit_principal: p_nonprofit_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT v_is_service AND v_uid IS NULL THEN
    RAISE EXCEPTION 'ensure_nonprofit_principal: not signed in'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_service AND NOT public.stakeholder_is_nonprofit_admin(v_org_id) THEN
    RAISE EXCEPTION 'ensure_nonprofit_principal: nonprofit admin required'
      USING ERRCODE = '42501';
  END IF;

  SELECT n.principal_id,
         n.name,
         n.ein,
         n.jurisdiction_code
    INTO v_principal_id,
         v_org_name,
         v_ein,
         v_jurisdiction
    FROM public.nonprofits n
   WHERE n.id = v_org_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ensure_nonprofit_principal: nonprofit not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_principal_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.stakeholder_principals sp
      WHERE sp.id = v_principal_id
        AND sp.deleted_at IS NULL
    ) THEN
      RETURN v_principal_id;
    END IF;
    v_principal_id := NULL;
  END IF;

  SELECT sp.id
    INTO v_principal_id
    FROM public.stakeholder_principals sp
   WHERE sp.linked_nonprofit_id = v_org_id
     AND sp.deleted_at IS NULL
   ORDER BY sp.created_at ASC
   LIMIT 1;

  IF v_principal_id IS NULL THEN
    v_display_name := left(COALESCE(NULLIF(btrim(COALESCE(v_org_name, '')), ''), v_org_id), 160);
    v_legal_name := NULLIF(left(btrim(COALESCE(v_org_name, '')), 240), '');
    v_clean_ein := CASE
      WHEN btrim(COALESCE(v_ein, '')) ~ '^[0-9]{2}-?[0-9]{7}$' THEN btrim(v_ein)
      ELSE NULL
    END;
    v_clean_jurisdiction := CASE
      WHEN char_length(btrim(COALESCE(v_jurisdiction, ''))) BETWEEN 2 AND 32
        THEN btrim(v_jurisdiction)
      ELSE 'US-CA'
    END;

    INSERT INTO public.stakeholder_principals (
      principal_kind,
      display_name,
      legal_name,
      linked_nonprofit_id,
      ein,
      jurisdiction_code,
      verification_tier,
      created_by
    )
    VALUES (
      'nonprofit',
      v_display_name,
      v_legal_name,
      v_org_id,
      v_clean_ein,
      v_clean_jurisdiction,
      'claimed_unverified',
      v_uid
    )
    ON CONFLICT (linked_nonprofit_id)
      WHERE linked_nonprofit_id IS NOT NULL AND deleted_at IS NULL
      DO NOTHING
    RETURNING id INTO v_principal_id;

    IF v_principal_id IS NOT NULL THEN
      v_seeded := true;
    ELSE
      SELECT sp.id
        INTO v_principal_id
        FROM public.stakeholder_principals sp
       WHERE sp.linked_nonprofit_id = v_org_id
         AND sp.deleted_at IS NULL
       ORDER BY sp.created_at ASC
       LIMIT 1;
    END IF;
  END IF;

  IF v_principal_id IS NULL THEN
    RAISE EXCEPTION 'ensure_nonprofit_principal: could not resolve principal'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_seeded AND v_uid IS NOT NULL THEN
    INSERT INTO public.principal_memberships (
      principal_id,
      user_id,
      role_tier,
      status
    )
    VALUES (
      v_principal_id,
      v_uid,
      'owner',
      'active'
    );
  END IF;

  UPDATE public.nonprofits
     SET principal_id = v_principal_id
   WHERE id = v_org_id
     AND principal_id IS DISTINCT FROM v_principal_id;

  RETURN v_principal_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_nonprofit_principal(text)
  FROM public, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ensure_nonprofit_principal(text)
  TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Additive principal-hat RLS policies on Wave 1 network & workspace tables
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS data_room_access_grants_principal_select ON public.data_room_access_grants;
CREATE POLICY data_room_access_grants_principal_select
  ON public.data_room_access_grants
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND requester_principal_id IS NOT NULL
    AND public.is_active_principal_hat(requester_principal_id)
  );

DROP POLICY IF EXISTS data_room_access_grants_principal_request_insert ON public.data_room_access_grants;
CREATE POLICY data_room_access_grants_principal_request_insert
  ON public.data_room_access_grants
  FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'pending'
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND revoked_at IS NULL
    AND requester_principal_id IS NOT NULL
    AND public.is_active_principal_hat(
      requester_principal_id,
      ARRAY['owner', 'admin', 'approver', 'member']
    )
  );

DROP POLICY IF EXISTS warm_intro_threads_principal_select ON public.warm_intro_threads;
CREATE POLICY warm_intro_threads_principal_select
  ON public.warm_intro_threads
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      (
        sender_principal_id IS NOT NULL
        AND public.is_active_principal_hat(sender_principal_id)
      )
      OR (
        target_principal_id IS NOT NULL
        AND status = 'claimed'
        AND public.is_active_principal_hat(target_principal_id)
      )
    )
  );

DROP POLICY IF EXISTS warm_intro_threads_principal_insert ON public.warm_intro_threads;
CREATE POLICY warm_intro_threads_principal_insert
  ON public.warm_intro_threads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_user_id = (SELECT auth.uid())
    AND sender_principal_id IS NOT NULL
    AND public.is_active_principal_hat(
      sender_principal_id,
      ARRAY['owner', 'admin', 'approver', 'member']
    )
  );

DROP POLICY IF EXISTS warm_intro_threads_principal_update ON public.warm_intro_threads;
CREATE POLICY warm_intro_threads_principal_update
  ON public.warm_intro_threads
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL
    AND sender_principal_id IS NOT NULL
    AND public.is_active_principal_hat(sender_principal_id, ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    sender_principal_id IS NOT NULL
    AND public.is_active_principal_hat(sender_principal_id, ARRAY['owner', 'admin'])
  );

DROP POLICY IF EXISTS workspace_pages_principal_select ON public.workspace_pages;
CREATE POLICY workspace_pages_principal_select
  ON public.workspace_pages
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND principal_id IS NOT NULL
    AND public.is_active_principal_hat(principal_id)
  );

DROP POLICY IF EXISTS workspace_workflow_placements_principal_select ON public.workspace_workflow_placements;
CREATE POLICY workspace_workflow_placements_principal_select
  ON public.workspace_workflow_placements
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND principal_id IS NOT NULL
    AND public.is_active_principal_hat(principal_id)
  );
