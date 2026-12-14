-- Private Storage bucket for Phil chat attachments (images and PDFs the user
-- attaches to a phil-v3 turn so the model can read them).
--
-- ===================================================================
-- RED-TIER. Applied to production 2026-07-27 on an explicit go from Dishant.
-- This bucket holds user-uploaded files that may contain PII and it adds RLS on
-- storage.objects, so it stays a human-authorised apply.
--
-- CORRECTED BEFORE FIRST APPLY: the draft cast the nonprofit path segment to
-- ::uuid. Both nonprofits.id and nonprofit_team.nonprofit_id are TEXT, so that
-- cast was wrong twice over. There is no uuid = text operator, and one live org
-- id is the literal 'mind-light-test-nonprofit', which throws
-- invalid input syntax for type uuid before any comparison happens. Every
-- upload would have failed closed. The comparison is text to text.
-- ===================================================================
--
-- Access model:
-- - Bucket is private (`public = false`); no anonymous access.
-- - Path convention: `<nonprofit_id>/<user_id>/<uuid>.<ext>` so RLS scopes by the
--   nonprofit_id in the first path segment (membership) and the user_id in the
--   second (own-folder writes). Mirrors the canonical membership check in
--   `_shared/philAccess.ts` (nonprofit_team, profile_id = auth.uid(), status = active).
-- - The phil-v3 Edge uses the service_role (bypasses storage RLS) to fetch bytes
--   or mint a short-lived signed URL for Anthropic; the browser client uploads
--   directly under RLS. Nothing here is publicly readable.
-- - Retention: the client removes the transient object after each turn. A later
--   scheduled job should prune abandoned objects left by interrupted sessions.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'phil-attachments',
  'phil-attachments',
  false,
  26214400, -- 25 MB per object (under Anthropic's per-request document ceiling)
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- storage.objects already has RLS enabled by Supabase; we only add scoped policies.
-- Idempotent: drop-then-create so a re-run is safe.

-- Read only from the caller's own folder inside an active nonprofit membership.
DROP POLICY IF EXISTS "phil_attachments_member_select" ON storage.objects;
CREATE POLICY "phil_attachments_member_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'phil-attachments'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.nonprofit_team t
      WHERE t.nonprofit_id = (storage.foldername(name))[1]
        AND t.profile_id = auth.uid()
        AND t.status = 'active'
    )
  );

-- Upload: active member AND only into the caller's own <nonprofit>/<user_id>/ folder.
DROP POLICY IF EXISTS "phil_attachments_member_insert" ON storage.objects;
CREATE POLICY "phil_attachments_member_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'phil-attachments'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.nonprofit_team t
      WHERE t.nonprofit_id = (storage.foldername(name))[1]
        AND t.profile_id = auth.uid()
        AND t.status = 'active'
    )
  );

-- Delete: a caller may remove their own uploads (own folder) within a nonprofit
-- they still actively belong to. Service-role pruning is unaffected (bypasses RLS).
DROP POLICY IF EXISTS "phil_attachments_owner_delete" ON storage.objects;
CREATE POLICY "phil_attachments_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'phil-attachments'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.nonprofit_team t
      WHERE t.nonprofit_id = (storage.foldername(name))[1]
        AND t.profile_id = auth.uid()
        AND t.status = 'active'
    )
  );
