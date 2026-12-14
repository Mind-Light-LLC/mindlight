-- Private Storage bucket for Phil RLHF / alignment corpora (PDF mirrors, large JSONL, mined feedback dumps).
--
-- Access model:
-- - Bucket is NOT public (`public = false`).
-- - No RLS policies on storage.objects for anon/authenticated roles → regular JWT clients cannot list/read objects.
-- - Upload/download from automation uses Supabase service_role (bypasses storage RLS), or short-lived signed URLs
--   produced by a privileged Edge Function you add later.
--
-- Repo tracks citations + tiny pilots only: projects/phil-training/
-- Set manifest.records.json `storage_pointer` to paths under this bucket (e.g. phil-training/mirrors/irs-pub-1828/p1828.pdf).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'phil-training',
  'phil-training',
  false,
  524288000,
  ARRAY[
    'application/pdf',
    'application/json',
    'application/x-ndjson',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
