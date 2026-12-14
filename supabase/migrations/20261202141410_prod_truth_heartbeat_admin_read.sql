-- prod_truth_heartbeat_admin_read
--
-- WHY. The Phil page "Loop health" card shows the always-on loop proof that
-- the loop-check and browser-journey runners write to
-- public.prod_truth_heartbeat (probes named `loop:*` and `loop-ui:*`). The
-- table has RLS on and ZERO policies (live, read-only check 2026-12-02), so
-- every signed-in read returns 0 rows and the card would say "No runs yet"
-- while runs exist.
--
-- WHAT. One permissive SELECT policy, TO authenticated only:
--   * the caller is a platform admin, through the same helper 75 live
--     policies already use (_internal.is_platform_admin(), SECURITY DEFINER,
--     reads public.profiles.role for auth.uid()); and
--   * the row is a loop proof row (probe starts with `loop`). The `status:*`
--     and `phil-v3` probe rows stay service-role only, as the 20260721143500
--     migration intended.
--
-- WHAT IT DOES NOT DO.
--   * No INSERT, UPDATE or DELETE policy for anyone. With RLS on and no write
--     policy, authenticated's existing table write grants stay inert, exactly
--     as today. The probes keep writing as service_role.
--   * Nothing for anon: the policy is TO authenticated, so anon still reads 0.
--   * It is the only policy on the table, so there is no other permissive
--     policy for it to OR with.
--
-- Idempotent: drop-if-exists then create under the same name.
-- Proof: node supabase/tests/runFinanceSqlTest.mjs prodTruthHeartbeatAdminRead

drop policy if exists prod_truth_heartbeat_platform_admin_read_loop
  on public.prod_truth_heartbeat;

create policy prod_truth_heartbeat_platform_admin_read_loop
  on public.prod_truth_heartbeat
  for select
  to authenticated
  using (
    probe like 'loop%'
    and (select _internal.is_platform_admin())
  );

comment on policy prod_truth_heartbeat_platform_admin_read_loop
  on public.prod_truth_heartbeat is
  'Platform admins read loop proof rows (loop:* and loop-ui:*) for the Phil page Loop health card. Read only; status:* and phil-v3 rows stay service-role only.';
