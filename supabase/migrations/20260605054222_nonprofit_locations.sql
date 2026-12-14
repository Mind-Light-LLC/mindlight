-- nonprofit_locations: a nonprofit's chapters / branches / program sites (its "reach").
-- One nonprofit (parent) has many locations. A location optionally belongs to a program.
-- Geocoding precision is stored per location; only published, coordinate-valid rows project
-- to the public map (see 20260604120200_public_map_items_locations_sync.sql).
-- Additive. RLS on with explicit policies. Mirrors the nonprofit_programs capability pattern.
-- No existing data is modified or deleted.

CREATE TABLE IF NOT EXISTS public.nonprofit_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  linked_program_id uuid REFERENCES public.nonprofit_programs (id) ON DELETE SET NULL,

  label text,
  location_type text NOT NULL DEFAULT 'chapter',

  latitude double precision,
  longitude double precision,
  address_line text,
  city text,
  state text,
  postal_code text,
  country text NOT NULL DEFAULT 'US',

  geocode_precision text,
  geocode_source text,
  geocoded_at timestamptz,

  is_primary boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active',
  verification_status text NOT NULL DEFAULT 'unverified',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Data-contract columns (docs/engineering/DATA_CONTRACT.md). Tenant scope is nonprofit_id
  -- (text); the uuid tenant_id key is phase 2 of the contract migration, so this table is
  -- allowlisted for tenant_id only in scripts/audit/row_contract_allowlist.json.
  source_system text NOT NULL DEFAULT 'mindlight',
  source_record_id text,
  deleted_at timestamptz,

  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT nonprofit_locations_type_check CHECK (
    location_type = ANY (ARRAY['hq','chapter','branch','program_site','service_area'])
  ),
  CONSTRAINT nonprofit_locations_status_check CHECK (
    status = ANY (ARRAY['active','inactive','archived'])
  ),
  CONSTRAINT nonprofit_locations_verification_check CHECK (
    verification_status = ANY (ARRAY['unverified','self_reported','verified'])
  ),
  CONSTRAINT nonprofit_locations_coords_check CHECK (
    (latitude IS NULL AND longitude IS NULL)
    OR (
      latitude IS NOT NULL AND longitude IS NOT NULL
      AND latitude >= -90 AND latitude <= 90
      AND longitude >= -180 AND longitude <= 180
      AND NOT (latitude = 0 AND longitude = 0)
    )
  )
);

COMMENT ON TABLE public.nonprofit_locations IS
  'Per-nonprofit locations (hq/chapter/branch/program_site/service_area) = the org reach. Parent: nonprofits. Optional program link. Source of truth for multi-location map plus public API/embed.';
COMMENT ON COLUMN public.nonprofit_locations.linked_program_id IS
  'If set, this is a location of a specific program; if null, an org-level location (hq/chapter/branch).';
COMMENT ON COLUMN public.nonprofit_locations.is_published IS
  'Public visibility gate (map plus public API/embed). Mirrors public_map_items.is_published.';
COMMENT ON COLUMN public.nonprofit_locations.geocode_precision IS
  'rooftop|point_of_interest|street|city|region|country|unknown. Set by the geocoding pipeline.';

CREATE INDEX IF NOT EXISTS idx_nonprofit_locations_nonprofit_id
  ON public.nonprofit_locations (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_nonprofit_locations_program_id
  ON public.nonprofit_locations (linked_program_id)
  WHERE linked_program_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_nonprofit_locations_published
  ON public.nonprofit_locations (is_published, status)
  WHERE is_published = true AND deleted_at IS NULL;
-- Connector dedupe key (DATA_CONTRACT.md): upsert imported locations by source identity.
CREATE UNIQUE INDEX IF NOT EXISTS uq_nonprofit_locations_source
  ON public.nonprofit_locations (source_system, source_record_id)
  WHERE source_record_id IS NOT NULL;
-- At most one primary location per nonprofit.
CREATE UNIQUE INDEX IF NOT EXISTS uq_nonprofit_locations_primary
  ON public.nonprofit_locations (nonprofit_id)
  WHERE is_primary = true;

-- updated_at maintenance via the shared trigger function.
DROP TRIGGER IF EXISTS set_nonprofit_locations_updated_at ON public.nonprofit_locations;
CREATE TRIGGER set_nonprofit_locations_updated_at
  BEFORE UPDATE ON public.nonprofit_locations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- RLS: default deny plus explicit policies.
ALTER TABLE public.nonprofit_locations ENABLE ROW LEVEL SECURITY;

-- Public reads only published + active rows. Simple boolean predicate (no definer function),
-- so anon can always evaluate it. This avoids the {public}+definer-fn anon-execute regression.
CREATE POLICY nonprofit_locations_select_published
  ON public.nonprofit_locations
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND status = 'active' AND deleted_at IS NULL);

-- Org members with the impact CRM capability can read all their locations (including drafts).
-- NOTE: capability key mirrors nonprofit_programs; tune if locations should use a different gate.
CREATE POLICY nonprofit_locations_select_members
  ON public.nonprofit_locations
  FOR SELECT
  TO authenticated
  USING (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

CREATE POLICY nonprofit_locations_insert_members
  ON public.nonprofit_locations
  FOR INSERT
  TO authenticated
  WITH CHECK (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

CREATE POLICY nonprofit_locations_update_members
  ON public.nonprofit_locations
  FOR UPDATE
  TO authenticated
  USING (public.user_has_capability(nonprofit_id, 'feature:impact_crm'))
  WITH CHECK (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

CREATE POLICY nonprofit_locations_delete_members
  ON public.nonprofit_locations
  FOR DELETE
  TO authenticated
  USING (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

GRANT SELECT ON public.nonprofit_locations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nonprofit_locations TO authenticated;
