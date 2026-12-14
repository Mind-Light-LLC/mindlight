-- Auth RLS initialization plan. auth.uid() was evaluated per row on the
-- pledge operation tables. Wrapping it as (select auth.uid()) evaluates it
-- once per statement. Membership in nonprofit_id stays per row.
-- Who is allowed does not change. Roles on the policies are unchanged.

alter policy pledge_creation_operations_read
  on _internal.pledge_creation_operations
  using (
    (created_by = (select auth.uid()))
    and (
      _internal.is_member_of_tenant(nonprofit_id)
      or _internal.is_platform_admin()
    )
  );

alter policy pledge_creation_operations_insert
  on _internal.pledge_creation_operations
  with check (
    (created_by = (select auth.uid()))
    and (
      _internal.is_member_of_tenant(nonprofit_id)
      or _internal.is_platform_admin()
    )
  );

alter policy pledge_payment_operations_select
  on public.pledge_payment_operations
  using (
    ((select auth.uid()) is not null)
    and (
      _internal.is_member_of_tenant(nonprofit_id)
      or _internal.is_platform_admin()
    )
  );
