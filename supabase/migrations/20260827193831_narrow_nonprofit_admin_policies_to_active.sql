-- Narrow every nonprofit_admins-gated policy to require status = 'active'.
--
-- THE FINDING (introspected against prod 2026-08-27, not inferred from the repo).
-- 22 policies across 7 tables gated on membership in `nonprofit_admins` while
-- ignoring `status` entirely. The predicate was literally:
--
--   nonprofit_id IN (SELECT nonprofit_id FROM nonprofit_admins WHERE user_id = auth.uid())
--
-- `nonprofit_admins_status_check` permits ('active','pending','revoked'), so any
-- row in that table granted access regardless of what its status said. Two
-- consequences, one latent and one blocking:
--
--   1. `revoked` was a no-op on these tables. Removing an administrator would not
--      have removed their read or write access to vendor records, vendor invoices,
--      recurring expenses, compliance reports, event revenue, expense requests, or
--      the audit log. Six of the seven tables are financial.
--   2. It blocked the provisional-membership work (Tier 0 onboarding). A `pending`
--      row was going to be how an unverified signup holds a workspace without
--      owning it; under these predicates that row would have granted an unverified
--      stranger write access to another organization's financial records.
--
-- NOT exploitable when written: all 4 live nonprofit_admins rows were `active` and
-- no code path writes `revoked`. This closes it before Tier 0 makes it reachable.
--
-- WHAT THIS DOES. Injects `AND nonprofit_admins.status = 'active'` inside each
-- nonprofit_admins subquery. Nothing else moves: role filters, the OR'd
-- `user_has_capability` branch, the platform-admin and own-row branches on
-- audit_logs, permissive/restrictive, command, and the role list are all preserved
-- verbatim. The bodies below were GENERATED from the live pg_policy definitions
-- rather than transcribed, so they cannot drift from what production actually had.
--
-- `user_has_capability` is deliberately untouched: it already filters
-- `status = 'active'`, on `nonprofit_team`. It was never the defect.
--
-- WHY DROP + CREATE, and why by the `_norm` names. `public.compliance_reports` was
-- normalized on 2026-08-03, and on a normalized table recreating a SOURCE policy
-- name is inert because the `_norm` copy keeps OR-ing in the old predicate (see
-- .claude/rules/security-truth.md). These statements therefore target the `_norm`
-- policies themselves. `rls:truth` was run on every affected table first.
--
-- KNOWN AND DELIBERATELY OUT OF SCOPE. 17 of these 22 policies apply to PUBLIC
-- (polroles = {0}), which includes `anon`, and `anon` holds SELECT on all seven
-- tables. Nothing leaks today only because `auth.uid()` is NULL for `anon`, so the
-- membership subquery returns no rows. That is correct but thin. Narrowing the
-- role lists is a separate change with a different blast radius and is carried as
-- its own cell rather than smuggled in here.

drop policy if exists audit_logs_select_merged on public.audit_logs;
create policy audit_logs_select_merged on public.audit_logs as permissive for select to authenticated
  using (((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))) OR ((user_id = ( SELECT auth.uid() AS uid)) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))))));

drop policy if exists compliance_reports_delete_norm on public.compliance_reports;
create policy compliance_reports_delete_norm on public.compliance_reports as permissive for delete to authenticated, anon
  using ((user_has_capability(nonprofit_id, 'feature:financial_command_center'::text) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));
comment on policy compliance_reports_delete_norm on public.compliance_reports is 'normalized 2026-08-03, OR of: Compliance reports are deletable by users with capability | Nonprofit admins can manage compliance reports';

drop policy if exists compliance_reports_insert_norm on public.compliance_reports;
create policy compliance_reports_insert_norm on public.compliance_reports as permissive for insert to authenticated, anon
  with check ((user_has_capability(nonprofit_id, 'feature:financial_command_center'::text) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));
comment on policy compliance_reports_insert_norm on public.compliance_reports is 'normalized 2026-08-03, OR of: Compliance reports are insertable by users with capability | Nonprofit admins can manage compliance reports';

drop policy if exists compliance_reports_select_norm on public.compliance_reports;
create policy compliance_reports_select_norm on public.compliance_reports as permissive for select to authenticated, anon
  using ((user_has_capability(nonprofit_id, 'feature:financial_command_center'::text) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text]))))) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));
comment on policy compliance_reports_select_norm on public.compliance_reports is 'normalized 2026-08-03, OR of: Compliance reports are viewable by users with capability | Nonprofit admins can manage compliance reports | Nonprofit admins can view compliance reports';

drop policy if exists compliance_reports_update_norm on public.compliance_reports;
create policy compliance_reports_update_norm on public.compliance_reports as permissive for update to authenticated, anon
  using ((user_has_capability(nonprofit_id, 'feature:financial_command_center'::text) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))))
  with check ((user_has_capability(nonprofit_id, 'feature:financial_command_center'::text) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active') AND (nonprofit_admins.role = ANY (ARRAY['owner'::text, 'admin'::text, 'editor'::text])))))));
comment on policy compliance_reports_update_norm on public.compliance_reports is 'normalized 2026-08-03, OR of: Compliance reports are updatable by users with capability | Nonprofit admins can manage compliance reports';

drop policy if exists event_revenue_delete on public.event_revenue;
create policy event_revenue_delete on public.event_revenue as permissive for delete to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists event_revenue_insert on public.event_revenue;
create policy event_revenue_insert on public.event_revenue as permissive for insert to public
  with check ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists event_revenue_select on public.event_revenue;
create policy event_revenue_select on public.event_revenue as permissive for select to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists expense_requests_select on public.expense_requests;
create policy expense_requests_select on public.expense_requests as permissive for select to public
  using (((submitted_by = ( SELECT auth.uid() AS uid)) OR (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active')))));

drop policy if exists expense_requests_update on public.expense_requests;
create policy expense_requests_update on public.expense_requests as permissive for update to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists recurring_expenses_delete on public.recurring_expenses;
create policy recurring_expenses_delete on public.recurring_expenses as permissive for delete to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists recurring_expenses_insert on public.recurring_expenses;
create policy recurring_expenses_insert on public.recurring_expenses as permissive for insert to public
  with check ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists recurring_expenses_select on public.recurring_expenses;
create policy recurring_expenses_select on public.recurring_expenses as permissive for select to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists recurring_expenses_update on public.recurring_expenses;
create policy recurring_expenses_update on public.recurring_expenses as permissive for update to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendor_invoices_delete on public.vendor_invoices;
create policy vendor_invoices_delete on public.vendor_invoices as permissive for delete to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendor_invoices_insert on public.vendor_invoices;
create policy vendor_invoices_insert on public.vendor_invoices as permissive for insert to public
  with check ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendor_invoices_select on public.vendor_invoices;
create policy vendor_invoices_select on public.vendor_invoices as permissive for select to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendor_invoices_update on public.vendor_invoices;
create policy vendor_invoices_update on public.vendor_invoices as permissive for update to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendors_delete on public.vendors;
create policy vendors_delete on public.vendors as permissive for delete to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendors_insert on public.vendors;
create policy vendors_insert on public.vendors as permissive for insert to public
  with check ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendors_select on public.vendors;
create policy vendors_select on public.vendors as permissive for select to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

drop policy if exists vendors_update on public.vendors;
create policy vendors_update on public.vendors as permissive for update to public
  using ((nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE (nonprofit_admins.user_id = ( SELECT auth.uid() AS uid) AND nonprofit_admins.status = 'active'))));

