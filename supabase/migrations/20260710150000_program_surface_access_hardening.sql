-- Access hardening for the generative program surfaces + field messaging.
--
-- Why this exists
--   The program-surface record store and the field-channel enrollment tables
--   shipped with RLS scoped by BARE nonprofit_team membership: any row matching
--   the caller's profile_id, with no status filter and no role floor. Two gaps
--   followed: (1) a suspended/removed-but-not-deleted member (status <> 'active')
--   still satisfied the policy on a direct PostgREST call, bypassing the Edge
--   gate which does check status; (2) a low-privilege member (volunteer, intern)
--   could write and delete the same rows as staff. This migration closes both by
--   rewriting the policies to require active status for all access, and a role
--   floor (staff and above) for writes to the field-channel tables that carry
--   worker phone PII.
--
-- Role model
--   Uses the existing public.nonprofit_team_role_tier(role) ladder (lower is more
--   privileged): founder/owner/executive_director/board_chair=0, admin=1,
--   *_director/finance/operations=2, manager=3, staff/member=4, volunteer=5,
--   intern=6, unknown=1. WRITE_FLOOR = tier <= 4 (staff and above), so volunteers
--   and interns can no longer enroll/remove field workers, while an executive
--   director (tier 0) is never locked out (the reason we do NOT use
--   check_nonprofit_access here: its weight table only knows owner/admin/editor/
--   viewer and would deny 'executive_director' and 'staff', the real roles in use).
--
-- Scope
--   - program_surface_records: add status='active' to every policy. Writes stay at
--     active-member level (using a tool's data, e.g. logging inventory, is
--     legitimate for any active member). Tool add/delete (surface CONFIG) is not
--     governed here; it flows through the manage-programs Edge handler.
--   - program_field_channels: add status='active' everywhere; require tier<=4 for
--     insert/update/delete (enrolling a phone is a real access grant).
--   - program_field_messages: add status='active' to the read policy.
--   Service-role Edge writes bypass RLS and are unaffected.
--
-- Idempotent: every policy is dropped-if-exists then recreated.

-- ── program_surface_records ────────────────────────────────────────────────

drop policy if exists "Team can read program surface records" on public.program_surface_records;
create policy "Team can read program surface records"
  on public.program_surface_records for select to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'));

drop policy if exists "Team can create program surface records" on public.program_surface_records;
create policy "Team can create program surface records"
  on public.program_surface_records for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = auth.uid() and nt.status = 'active')
    and program_id in (select id from public.nonprofit_programs where nonprofit_programs.nonprofit_id = program_surface_records.nonprofit_id));

drop policy if exists "Team can update program surface records" on public.program_surface_records;
create policy "Team can update program surface records"
  on public.program_surface_records for update to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'))
  with check (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'));

drop policy if exists "Team can delete program surface records" on public.program_surface_records;
create policy "Team can delete program surface records"
  on public.program_surface_records for delete to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'));

-- ── program_field_channels (worker phone PII: writes require staff+) ────────

drop policy if exists "Team can read field channels" on public.program_field_channels;
create policy "Team can read field channels"
  on public.program_field_channels for select to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'));

drop policy if exists "Team can create field channels" on public.program_field_channels;
create policy "Team can create field channels"
  on public.program_field_channels for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = auth.uid() and nt.status = 'active'
        and public.nonprofit_team_role_tier(nt.role) <= 4)
    and program_id in (select id from public.nonprofit_programs where nonprofit_programs.nonprofit_id = program_field_channels.nonprofit_id));

drop policy if exists "Team can update field channels" on public.program_field_channels;
create policy "Team can update field channels"
  on public.program_field_channels for update to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'
      and public.nonprofit_team_role_tier(nt.role) <= 4))
  with check (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'
      and public.nonprofit_team_role_tier(nt.role) <= 4));

drop policy if exists "Team can delete field channels" on public.program_field_channels;
create policy "Team can delete field channels"
  on public.program_field_channels for delete to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'
      and public.nonprofit_team_role_tier(nt.role) <= 4));

-- ── program_field_messages ─────────────────────────────────────────────────

drop policy if exists "Team can read field messages" on public.program_field_messages;
create policy "Team can read field messages"
  on public.program_field_messages for select to authenticated
  using (nonprofit_id in (
    select nt.nonprofit_id from public.nonprofit_team nt
    where nt.profile_id = auth.uid() and nt.status = 'active'));

-- end of migration: program_surface_access_hardening
