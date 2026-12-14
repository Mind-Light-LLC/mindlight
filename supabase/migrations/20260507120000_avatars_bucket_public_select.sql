-- Avatar bucket: allow authenticated/anon SELECT on objects so public URLs and transforms behave
-- consistently after storage RLS hardening (INSERT paths remain scoped to owner).
DROP POLICY IF EXISTS "Public read access for avatar objects" ON storage.objects;

CREATE POLICY "Public read access for avatar objects"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'avatars');
