-- Workstream C (see docs/engineering/SUPABASE_CUTOVER_AND_DATA_GATES.md §4): org export zips in Storage with retention row metadata.
-- RLS: team members can read table rows; writes via service role in edge functions only.

CREATE TABLE IF NOT EXISTS public.org_archives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  bucket_id text NOT NULL DEFAULT 'org-exports',
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status = ANY (ARRAY['ready', 'purged'])),
  manifest_version int NOT NULL DEFAULT 1,
  legal_hold boolean NOT NULL DEFAULT false,
  bytes bigint,
  content_sha256 text,
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

COMMENT ON TABLE public.org_archives IS 'Index for org data export zips; objects live in Storage (bucket_id + storage_path). Purge after expires_at unless legal_hold.';

CREATE INDEX IF NOT EXISTS org_archives_nonprofit_id_idx ON public.org_archives (nonprofit_id);
CREATE INDEX IF NOT EXISTS org_archives_expires_ready_idx
  ON public.org_archives (expires_at)
  WHERE (NOT legal_hold) AND (status = 'ready');

ALTER TABLE public.org_archives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Team members can read org_archives for their org" ON public.org_archives;
CREATE POLICY "Team members can read org_archives for their org"
  ON public.org_archives
  FOR SELECT
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND COALESCE(nt.status, '') = 'active'
    )
  );

-- Private bucket: zip exports only (edge uploads with service role).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'org-exports',
  'org-exports',
  false,
  52428800,
  ARRAY['application/zip', 'application/x-zip-compressed']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Read objects in org-exports when the first path segment is a nonprofit the user belongs to.
DROP POLICY IF EXISTS "Team members can read their org export objects" ON storage.objects;
CREATE POLICY "Team members can read their org export objects"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'org-exports'
    AND (string_to_array(name, '/'))[1] IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND COALESCE(nt.status, '') = 'active'
    )
  );
