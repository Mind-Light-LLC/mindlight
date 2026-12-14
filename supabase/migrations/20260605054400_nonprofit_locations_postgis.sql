-- OPTIONAL, REVIEW CAREFULLY: introduces PostGIS (first use in this database) and adds a
-- generated geography(Point, 4326) column plus a GIST index to nonprofit_locations for fast
-- spatial queries (within-viewport, radius, nearest). The table works without this; lat/lng
-- plus btree indexes already cover v1. Apply this once you want spatial indexing.
-- Additive. No existing data is modified. Safe to defer or drop.

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;

ALTER TABLE public.nonprofit_locations
  ADD COLUMN IF NOT EXISTS geog extensions.geography(Point, 4326)
  GENERATED ALWAYS AS (
    CASE
      WHEN latitude IS NULL OR longitude IS NULL THEN NULL
      ELSE extensions.st_setsrid(extensions.st_makepoint(longitude, latitude), 4326)::extensions.geography
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS idx_nonprofit_locations_geog
  ON public.nonprofit_locations
  USING gist (geog);

COMMENT ON COLUMN public.nonprofit_locations.geog IS
  'Auto-generated PostGIS point from longitude/latitude (SRID 4326) for spatial indexing. Null until coords set.';
