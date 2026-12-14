-- Widen phil-attachments storage bucket allowed_mime_types for OOXML and plain-text documents,
-- and append text/markdown to nonprofit-assets so durable chat attachment intake succeeds.
--
-- Notes:
-- 1. Commit 705b53446 widened PHIL_ATTACHMENT_DOC_TYPES in TypeScript without updating
--    storage.buckets.allowed_mime_types on phil-attachments, causing Supabase Storage to
--    reject .docx, .xlsx, .csv, .txt, and .md uploads before Phil Edge ingress ran.
-- 2. Legacy OLE2 binary formats (application/msword, application/vnd.ms-excel) remain
--    intentionally excluded from phil-attachments.
-- 3. Defines _internal.phil_attachments_mime_allowlist_v2() so release:brief proves this
--    migration NOT APPLIED before apply and APPLIED after apply by object.
-- 4. Zero changes to storage.objects RLS policies.

CREATE OR REPLACE FUNCTION _internal.phil_attachments_mime_allowlist_v2()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT ARRAY[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain',
    'text/markdown'
  ]::text[];
$$;

REVOKE ALL ON FUNCTION _internal.phil_attachments_mime_allowlist_v2() FROM PUBLIC, anon, authenticated;

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = _internal.phil_attachments_mime_allowlist_v2()
WHERE id = 'phil-attachments';

UPDATE storage.buckets
SET allowed_mime_types = array_append(allowed_mime_types, 'text/markdown')
WHERE id = 'nonprofit-assets'
  AND allowed_mime_types IS NOT NULL
  AND NOT ('text/markdown' = ANY(allowed_mime_types));
