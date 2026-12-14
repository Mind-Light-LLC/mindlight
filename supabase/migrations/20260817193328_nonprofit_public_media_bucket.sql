-- 20260817193328_nonprofit_public_media_bucket.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_public_media_bucket
--
-- The `nonprofit-public-media` bucket: PUBLIC marketing imagery an org uploads
-- to show people (event cover photos first; event gallery assets ride the same
-- door). Backs the shared `uploadWorkspaceFile` contract's public-media routing.
--
-- Why a public bucket, and not `nonprofit-assets`:
-- - Event covers render on anonymous surfaces (guest RSVP, the public discovery
--   profile rail reads `header_image_url` raw with no signing pass). A private
--   bucket hands those surfaces a dead URL. Same argument, verbatim, as
--   `nonprofit-logos` (20260805164137) and `avatars` (20260507120000): storing a
--   deliberately public image privately breaks exactly the surface it exists for.
-- - Privacy class stays separated by construction: receipts, compliance docs and
--   grant files keep the private `nonprofit-assets` bucket; only the marketing
--   doors of the upload contract route here, and the images-only mime allowlist
--   refuses documents at the storage layer regardless of caller.
--
-- Why this exists at all: every event cover upload today is refused by RLS. The
-- client wrote to `event-headers/<orgId>/...`, and storage_object_nonprofit_id
-- (20260427154500) reads folder segment 1 as the owning org, so the policy was
-- asked to authorize the literal string 'event-headers' and never could. This is
-- the third occurrence of the one disease (logos until 20260805164137, events
-- and the gallery tile today): an upload surface whose path shape and policies
-- were never checked against each other.
--
-- Path shape: <nonprofitId>/media/<uuid>_<slug>. Segment 1 resolves the org for
-- RLS; 10MB ceiling (the client recompresses to ~0.8MB webp before upload).
--
-- Additive only: one bucket row (idempotent upsert), four policies (drop+create).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nonprofit-public-media',
  'nonprofit-public-media',
  true,
  10485760, -- 10 MB
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Writes: any authenticated member of the org named by path segment 1, the same
-- predicate the live workspace-library storage policies and the
-- `workspace_files` table policies already use, so whoever can record the file
-- row can also put the bytes. Per-verb policies on purpose (never FOR ALL).

DROP POLICY IF EXISTS "Team can insert public media objects" ON storage.objects;
CREATE POLICY "Team can insert public media objects"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'nonprofit-public-media'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Team can update public media objects" ON storage.objects;
CREATE POLICY "Team can update public media objects"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-public-media'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    bucket_id = 'nonprofit-public-media'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Team can delete public media objects" ON storage.objects;
CREATE POLICY "Team can delete public media objects"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-public-media'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
    )
  );

-- Read: everyone, on purpose. The bucket exists for imagery orgs publish.
-- Mirrors the avatars precedent (20260507120000) so storage-API reads and
-- image transforms behave consistently with the public-URL path.

DROP POLICY IF EXISTS "Public read access for public media objects" ON storage.objects;
CREATE POLICY "Public read access for public media objects"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'nonprofit-public-media');
