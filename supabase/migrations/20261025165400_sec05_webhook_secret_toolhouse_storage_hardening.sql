-- 20261025165400_sec05_webhook_secret_toolhouse_storage_hardening.sql
--
-- Allocated by: npm run migrations:new -- sec05_webhook_secret_toolhouse_storage_hardening
--
-- Hardens four database security surfaces verified against live production
-- (zdcbqrqriawuutsbambd) on 2026-10-25:
--   1. public.nonprofit_webhook_subscriptions: withhold signing_secret from
--      anon and authenticated via column-level SELECT grants (matching the
--      DB-02 pattern on connector tables) and restrict all four RLS policies
--      to authenticated org leadership or feature:settings_admin.
--   2. toolhouse_reader: pin NOLOGIN NOINHERIT NOBYPASSRLS and revoke any
--      membership from anon and authenticated so the internal GTM reader role
--      cannot be assumed by browser roles while preserving the verify-by-object
--      invariants of 20261009233227_toolhouse_reader.sql.
--   3. Legacy connector tables (google_workspace_connections, lgl_connections,
--      qb_connections, sf_connections, social_connections): revoke anon table
--      privileges, scope RLS policies to authenticated only, and remove the
--      cross-tenant profiles.role = 'admin' clause from
--      google_workspace_connections_select_norm.
--   4. storage.buckets (id = 'grants'): enforce a 50 MiB file_size_limit and
--      explicit allowed_mime_types allowlist.

begin;

-- 1. Webhook subscriptions: withhold signing_secret from browser roles and
--    require org leadership or feature:settings_admin on all four policies.
revoke all on table public.nonprofit_webhook_subscriptions from anon;
revoke select on table public.nonprofit_webhook_subscriptions from authenticated;

grant select (
  id,
  nonprofit_id,
  url,
  event_types,
  enabled,
  created_by,
  created_at
) on table public.nonprofit_webhook_subscriptions to authenticated;

drop policy if exists nonprofit_webhook_subscriptions_select_norm
  on public.nonprofit_webhook_subscriptions;
create policy nonprofit_webhook_subscriptions_select_norm
  on public.nonprofit_webhook_subscriptions
  for select
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (
          array[
            'founder'::text,
            'owner'::text,
            'executive_director'::text,
            'admin'::text,
            'development_director'::text
          ]
        )
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists nonprofit_webhook_subscriptions_insert_norm
  on public.nonprofit_webhook_subscriptions;
create policy nonprofit_webhook_subscriptions_insert_norm
  on public.nonprofit_webhook_subscriptions
  for insert
  to authenticated
  with check (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (
          array[
            'founder'::text,
            'owner'::text,
            'executive_director'::text,
            'admin'::text,
            'development_director'::text
          ]
        )
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists nonprofit_webhook_subscriptions_update_norm
  on public.nonprofit_webhook_subscriptions;
create policy nonprofit_webhook_subscriptions_update_norm
  on public.nonprofit_webhook_subscriptions
  for update
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (
          array[
            'founder'::text,
            'owner'::text,
            'executive_director'::text,
            'admin'::text,
            'development_director'::text
          ]
        )
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  )
  with check (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (
          array[
            'founder'::text,
            'owner'::text,
            'executive_director'::text,
            'admin'::text,
            'development_director'::text
          ]
        )
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists nonprofit_webhook_subscriptions_delete_norm
  on public.nonprofit_webhook_subscriptions;
create policy nonprofit_webhook_subscriptions_delete_norm
  on public.nonprofit_webhook_subscriptions
  for delete
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (
          array[
            'founder'::text,
            'owner'::text,
            'executive_director'::text,
            'admin'::text,
            'development_director'::text
          ]
        )
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

-- 2. Ensure toolhouse_reader remains NOLOGIN, NOINHERIT, NOBYPASSRLS and
--    unreachable from anon or authenticated.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'toolhouse_reader') then
    alter role toolhouse_reader
      nologin noinherit nocreatedb nocreaterole nobypassrls;
    revoke toolhouse_reader from anon, authenticated;
  end if;
end
$$;

-- 3. Legacy connector tables: revoke anon privileges, target authenticated
--    only, and remove the cross-tenant profiles.role = 'admin' clause from
--    google_workspace_connections_select_norm.
revoke all on table
  public.google_workspace_connections,
  public.lgl_connections,
  public.qb_connections,
  public.sf_connections,
  public.social_connections
from anon;

drop policy if exists google_workspace_connections_select_norm
  on public.google_workspace_connections;
create policy google_workspace_connections_select_norm
  on public.google_workspace_connections
  for select
  to authenticated
  using (user_id = (select auth.uid() as uid));

drop policy if exists google_workspace_connections_insert_norm
  on public.google_workspace_connections;
create policy google_workspace_connections_insert_norm
  on public.google_workspace_connections
  for insert
  to authenticated
  with check (user_id = (select auth.uid() as uid));

drop policy if exists google_workspace_connections_update_norm
  on public.google_workspace_connections;
create policy google_workspace_connections_update_norm
  on public.google_workspace_connections
  for update
  to authenticated
  using (user_id = (select auth.uid() as uid))
  with check (user_id = (select auth.uid() as uid));

drop policy if exists google_workspace_connections_delete_norm
  on public.google_workspace_connections;
create policy google_workspace_connections_delete_norm
  on public.google_workspace_connections
  for delete
  to authenticated
  using (user_id = (select auth.uid() as uid));

drop policy if exists lgl_connections_select_norm on public.lgl_connections;
create policy lgl_connections_select_norm
  on public.lgl_connections
  for select
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists lgl_connections_insert_norm on public.lgl_connections;
create policy lgl_connections_insert_norm
  on public.lgl_connections
  for insert
  to authenticated
  with check (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (array['admin'::text, 'owner'::text, 'executive_director'::text])
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists lgl_connections_update_norm on public.lgl_connections;
create policy lgl_connections_update_norm
  on public.lgl_connections
  for update
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (array['admin'::text, 'owner'::text, 'executive_director'::text])
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  )
  with check (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (array['admin'::text, 'owner'::text, 'executive_director'::text])
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists lgl_connections_delete_norm on public.lgl_connections;
create policy lgl_connections_delete_norm
  on public.lgl_connections
  for delete
  to authenticated
  using (
    (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
        and nonprofit_team.role = any (array['admin'::text, 'owner'::text, 'executive_director'::text])
    ))
    or public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
  );

drop policy if exists qb_connections_select_norm on public.qb_connections;
create policy qb_connections_select_norm
  on public.qb_connections
  for select
  to authenticated
  using (
    public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
    or (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    ))
  );

drop policy if exists qb_connections_insert_norm on public.qb_connections;
create policy qb_connections_insert_norm
  on public.qb_connections
  for insert
  to authenticated
  with check (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists qb_connections_update_norm on public.qb_connections;
create policy qb_connections_update_norm
  on public.qb_connections
  for update
  to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text))
  with check (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists qb_connections_delete_norm on public.qb_connections;
create policy qb_connections_delete_norm
  on public.qb_connections
  for delete
  to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists sf_connections_select_norm on public.sf_connections;
create policy sf_connections_select_norm
  on public.sf_connections
  for select
  to authenticated
  using (
    public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text)
    or (nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    ))
  );

drop policy if exists sf_connections_insert_norm on public.sf_connections;
create policy sf_connections_insert_norm
  on public.sf_connections
  for insert
  to authenticated
  with check (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists sf_connections_update_norm on public.sf_connections;
create policy sf_connections_update_norm
  on public.sf_connections
  for update
  to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text))
  with check (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists sf_connections_delete_norm on public.sf_connections;
create policy sf_connections_delete_norm
  on public.sf_connections
  for delete
  to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:settings_admin'::text));

drop policy if exists social_connections_select on public.social_connections;
create policy social_connections_select
  on public.social_connections
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    )
  );

drop policy if exists social_connections_insert on public.social_connections;
create policy social_connections_insert
  on public.social_connections
  for insert
  to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    )
  );

drop policy if exists social_connections_update on public.social_connections;
create policy social_connections_update
  on public.social_connections
  for update
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    )
  );

drop policy if exists social_connections_delete on public.social_connections;
create policy social_connections_delete
  on public.social_connections
  for delete
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid() as uid)
    )
  );

-- 4. Cap the grants storage bucket at 50 MiB and restrict allowed MIME types.
do $$
begin
  update storage.buckets
     set file_size_limit = 52428800,
         allowed_mime_types = array[
           'application/pdf',
           'application/msword',
           'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/vnd.ms-excel',
           'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
           'text/plain',
           'text/csv',
           'image/png',
           'image/jpeg',
           'image/webp'
         ]
   where id = 'grants';
end
$$;

commit;
