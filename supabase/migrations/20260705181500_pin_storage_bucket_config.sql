-- Pin storage bucket security config in code and make nonprofit-assets private.
--
-- Until now the public flag, mime allowlist, and size limit of both buckets
-- lived only in Dashboard state (live values before this migration:
-- nonprofit-assets public=true with NO mime allowlist; avatars public=true with
-- no size limit and no allowlist). nonprofit-assets began as a logo bucket but
-- now holds compliance filings, grant proposals, workspace files, and chat
-- attachments; with public=true every object was world-readable at a guessable
-- nonprofit_id-prefixed URL with zero auth. This migration:
--
--   1. Pins nonprofit-assets private with an explicit allowlist (no SVG or
--      other active content) and the 25 MB workspace limit.
--   2. Adds the org-scoped SELECT policy the 20260427154500 hardening dropped
--      without replacement (reads previously worked only because the bucket
--      was public). Signed-URL reads in the app depend on this policy.
--   3. Pins avatars public (team avatars render on public nonprofit pages)
--      with an images-only allowlist (no SVG) and a 5 MB cap.
--
-- App reads go through signed URLs as of the same release
-- (resolveNonprofitAssetUrl in src/api/domains/storage.ts); signed URLs also
-- work while a bucket is still public, so code and migration can deploy in
-- either order.

-- 1) nonprofit-assets: private, explicit mime allowlist, 25 MB.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nonprofit-assets',
  'nonprofit-assets',
  false,
  26214400,
  ARRAY[
    'image/png', 'image/jpeg', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'application/zip',
    'video/mp4', 'video/quicktime',
    'audio/mpeg', 'audio/mp4', 'audio/wav'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2) Org-scoped read access. Membership (nonprofit_team) covers chat
--    attachments and workspace files; can_manage_storage_for_nonprofit covers
--    document managers and platform admins. storage_object_nonprofit_id
--    resolves both path shapes ({npId}/... and chat-assets/{npId}/...).
DROP POLICY IF EXISTS "Org members can read nonprofit assets" ON storage.objects;
CREATE POLICY "Org members can read nonprofit assets"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'nonprofit-assets'
    AND (
      public.storage_object_nonprofit_id(name) IN (
        SELECT nonprofit_team.nonprofit_id::text
        FROM public.nonprofit_team
        WHERE nonprofit_team.profile_id = auth.uid()
      )
      OR public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
    )
  );

-- 3) avatars: stays public (rendered on public nonprofit pages), images only,
--    5 MB. The client recompresses avatars to WebP well under this cap.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/gif', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
