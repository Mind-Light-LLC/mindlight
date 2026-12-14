-- 20260813152430_avatars_owner_select_policy.sql
--
-- Allocated by: npm run migrations:new -- avatars_owner_select_policy
--
-- Restore an owner-scoped SELECT policy on the `avatars` bucket. Without one,
-- every profile photo upload in the product fails.
--
-- What broke. 20260725000000_revoke_definer_rpc_surface.sql dropped
-- "Public read access for avatar objects", the only SELECT policy naming the
-- avatars bucket, to stop clients enumerating every object in it. The reasoning
-- was that a public bucket serves object URLs without consulting RLS, so reads
-- would keep working. That part was right: avatar images still render. What it
-- missed is that WRITES need the SELECT policy too.
--
-- PostgreSQL applies SELECT policies to rows produced by a RETURNING clause, and
-- storage-api issues its insert with RETURNING to build the upload response. So
-- with no SELECT policy the row is invisible the instant it is written and the
-- whole statement is rejected as "new row violates row-level security policy",
-- attributed to the insert, which is why this reads as a broken write policy and
-- not a missing read policy. Verified against prod on 2026-08-13, as the real
-- signed-in user, in rolled-back transactions:
--
--   plain INSERT                        -> succeeds (the INSERT policy is fine)
--   INSERT ... RETURNING                -> ERROR: new row violates RLS policy
--   INSERT ... ON CONFLICT DO UPDATE    -> ERROR: new row violates RLS policy
--   owner SELECT of their own object    -> 0 rows
--
-- Last successful avatar write on prod was 2026-07-03; the policy was dropped
-- 2026-07-25. Every upload since has failed for every user.
--
-- The fix. Add SELECT back, but scoped to the caller's own object instead of the
-- blanket public read that was dropped. Enumeration stays closed: a caller can
-- only see the path that already encodes their own uid. Public avatar rendering
-- is unaffected either way, since `avatars` is a public bucket and object
-- fetches over the public URL never consult RLS.
--
-- The predicate is copied verbatim from the sibling write policies added in
-- 20260427154500_security_admin_rls_storage_hardening.sql, including the legacy
-- `<uid>-<timestamp>.webp` flat-name arm alongside the current
-- `<uid>/profile.webp` folder form, so an owner can still read the objects they
-- wrote before the path convention changed.
--
-- Additive: one new policy on an existing table, no data touched.

drop policy if exists "Users can read own avatar objects" on storage.objects;
create policy "Users can read own avatar objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (
      name like (auth.uid()::text || '-%')
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );
