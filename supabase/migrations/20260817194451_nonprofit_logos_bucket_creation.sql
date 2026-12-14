-- 20260817194451_nonprofit_logos_bucket_creation.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_logos_bucket_creation
--
-- Create the `nonprofit-logos` bucket in environments that lack it.
--
-- The bucket exists on prod (verified by object 2026-08-17: public=t,
-- file_size_limit=5242880, four raster image mimes) but NO active migration
-- creates it. Its creation lives only in the unapplied archive
-- (supabase/_archive/create_logo_bucket.sql), so a fresh environment that
-- replays supabase/migrations/ gets the write policies from 20260805164137
-- attached to a bucket that does not exist, and every logo upload fails on
-- "bucket not found" while the policy layer looks fully configured.
--
-- Values mirror the live prod row EXACTLY, and the upsert makes this a no-op
-- against prod while making a replayed environment whole. Additive only.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nonprofit-logos',
  'nonprofit-logos',
  true,
  5242880, -- 5 MB
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
