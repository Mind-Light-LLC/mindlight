-- 20260905235254_rls_initplan_remaining_seven.sql
--
-- Allocated by: npm run migrations:new -- rls_initplan_remaining_seven
--
-- Wrap the last seven bare `auth.uid()` calls in RLS policies as
-- `(select auth.uid())` so Postgres evaluates them once per statement (an
-- InitPlan) instead of once per row. Measured live 2026-09-05: 460 policies
-- call auth.uid(); 453 were already wrapped by 20260725010000; these seven
-- were created after that migration (the case-management spine,
-- 20260905191223, and the campaign_tasks team policy, 20260803044000) and
-- inherited the per-row form.
--
-- Semantics are unchanged: each predicate below is the live definition from
-- pg_policies with only the auth.uid() call wrapped. No role, command, or
-- permissive/restrictive setting moves. Additive, non-destructive.
--
-- Verify by object after apply:
--   select count(*) from pg_policies where schemaname='public'
--     and (coalesce(qual,'')||coalesce(with_check,'')) ~* 'auth\.(uid|jwt|role|email)\(\)'
--     and (coalesce(qual,'')||coalesce(with_check,'')) !~* '\(\s*select\s+auth\.';
--   -- expected: 0

alter policy "Team members can update campaign tasks" on public.campaign_tasks
  using (
    campaign_id in (
      select campaigns.id from public.campaigns
      where campaigns.nonprofit_id in (
          select nonprofit_team.nonprofit_id from public.nonprofit_team
          where nonprofit_team.profile_id = (select auth.uid())
            and nonprofit_team.role = any (array['founder'::text, 'executive_director'::text, 'admin'::text, 'development_director'::text])
        )
        or campaigns.nonprofit_id in (
          select nonprofits.id from public.nonprofits
          where nonprofits.owner_id = (select auth.uid())
        )
    )
  )
  with check (
    campaign_id in (
      select campaigns.id from public.campaigns
      where campaigns.nonprofit_id in (
          select nonprofit_team.nonprofit_id from public.nonprofit_team
          where nonprofit_team.profile_id = (select auth.uid())
            and nonprofit_team.role = any (array['founder'::text, 'executive_director'::text, 'admin'::text, 'development_director'::text])
        )
        or campaigns.nonprofit_id in (
          select nonprofits.id from public.nonprofits
          where nonprofits.owner_id = (select auth.uid())
        )
    )
  );

alter policy donor_interactions_insert_norm on public.donor_interactions
  with check (
    (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
    and (created_by is null or created_by = (select auth.uid()))
  );

alter policy people_insert_member on public.people
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = (select auth.uid())
  );

alter policy people_update_leader_or_owner on public.people
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and (
      _internal.is_tenant_leader(nonprofit_id)
      or exists (
        select 1 from public.program_enrollments e
        where e.person_id = people.id and e.owner_profile_id = (select auth.uid())
      )
    )
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and (
      _internal.is_tenant_leader(nonprofit_id)
      or exists (
        select 1 from public.program_enrollments e
        where e.person_id = people.id and e.owner_profile_id = (select auth.uid())
      )
    )
  );

alter policy program_enrollments_insert_member on public.program_enrollments
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and created_by = (select auth.uid())
    and can_see_person(person_id)
    and exists (
      select 1 from public.nonprofit_programs np
      where np.id = program_enrollments.program_id
        and np.nonprofit_id = program_enrollments.nonprofit_id
    )
  );

alter policy program_enrollments_update_leader_or_owner on public.program_enrollments
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    and (_internal.is_tenant_leader(nonprofit_id) or owner_profile_id = (select auth.uid()))
  )
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and (_internal.is_tenant_leader(nonprofit_id) or owner_profile_id = (select auth.uid()))
  );

alter policy service_events_insert_member on public.service_events
  with check (
    _internal.is_member_of_tenant(nonprofit_id)
    and recorded_by = (select auth.uid())
    and can_see_person(person_id)
    and exists (
      select 1 from public.program_enrollments e
      where e.id = service_events.enrollment_id
        and e.person_id = service_events.person_id
        and e.program_id = service_events.program_id
        and e.nonprofit_id = service_events.nonprofit_id
    )
  );
