-- 20260805164137_nonprofit_logos_storage_policies.sql
--
-- Allocated by: npm run migrations:new -- nonprofit_logos_storage_policies
--
-- Write policies for the `nonprofit-logos` storage bucket.
--
-- The bucket has existed and been PUBLIC (read) since the archived
-- create_logo_bucket.sql, but `storage.objects` carried NO policy naming it, so
-- every browser INSERT was denied by RLS. That is why nothing in the product
-- ever wrote a logo: the only `logo_url` values on prod are external URLs from
-- enrichment or a static asset path, and an org whose enrichment missed had a
-- permanent "No logo added" state with nothing to click.
--
-- Read stays public on purpose. A logo renders on the public discovery map and
-- the logged-out org profile, so storing it in the private `nonprofit-assets`
-- bucket and handing out signed URLs would break exactly the surface it exists
-- for.
--
-- Predicates mirror the live `nonprofit-assets` policies EXACTLY, including the
-- same two helpers, so the path shape `<nonprofitId>/...` resolves the owning
-- org and only a caller holding a document-management capability may write:
--   public.storage_object_nonprofit_id(name)      -> first folder segment
--   public.can_manage_storage_for_nonprofit(text) -> auth.uid() + capability
--
-- Additive: three new policies on an existing table, no data touched.

drop policy if exists "Org document managers can insert nonprofit logos" on storage.objects;
create policy "Org document managers can insert nonprofit logos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'nonprofit-logos'
    and public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );

drop policy if exists "Org document managers can update nonprofit logos" on storage.objects;
create policy "Org document managers can update nonprofit logos"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'nonprofit-logos'
    and public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  )
  with check (
    bucket_id = 'nonprofit-logos'
    and public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );

drop policy if exists "Org document managers can delete nonprofit logos" on storage.objects;
create policy "Org document managers can delete nonprofit logos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'nonprofit-logos'
    and public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );
