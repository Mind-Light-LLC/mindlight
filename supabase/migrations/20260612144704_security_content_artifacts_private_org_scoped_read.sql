-- Security deep dive 2026-06-12, finding DB-2: the content_artifacts bucket was public and
-- listable, and its SELECT policy allowed anon/authenticated to read every org's generated
-- artifacts. Make the bucket private and scope reads to active members of the owning org,
-- mirroring the existing insert/delete predicate. App serving moves to signed URLs.
-- Applied to prod 2026-06-12 via MCP apply_migration; this file mirrors the remote version.
UPDATE storage.buckets SET public = false WHERE id = 'content_artifacts';

DROP POLICY IF EXISTS "content_artifacts_storage_select" ON storage.objects;

CREATE POLICY "content_artifacts_storage_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'content_artifacts' AND
    (storage.foldername(name))[1] = 'org' AND
    (storage.foldername(name))[2] IN (
      SELECT nt.nonprofit_id FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid() AND nt.status = 'active'
    )
  );
