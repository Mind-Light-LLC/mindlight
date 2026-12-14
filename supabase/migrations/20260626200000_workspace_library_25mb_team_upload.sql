-- Workspace library: raise nonprofit-assets limit to 25 MB and let any org team
-- member upload into the workspace/ prefix (metadata lives in workspace_files).

UPDATE storage.buckets
SET file_size_limit = 26214400
WHERE id = 'nonprofit-assets';

CREATE POLICY "Team can insert workspace library objects"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'nonprofit-assets'
    AND (storage.foldername(name))[2] = 'workspace'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = auth.uid()
    )
  );

CREATE POLICY "Team can update workspace library objects"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-assets'
    AND (storage.foldername(name))[2] = 'workspace'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'nonprofit-assets'
    AND (storage.foldername(name))[2] = 'workspace'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = auth.uid()
    )
  );

CREATE POLICY "Team can delete workspace library objects"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-assets'
    AND (storage.foldername(name))[2] = 'workspace'
    AND public.storage_object_nonprofit_id(name) IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = auth.uid()
    )
  );
