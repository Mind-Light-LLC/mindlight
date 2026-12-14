-- 20260701011111_prevent_profile_privilege_escalation.sql
-- SECURITY (CRITICAL): block self-elevation to admin via public.profiles.
--
-- Root cause: the {public} FOR ALL policy "Users can manage their own profile"
-- (USING id = auth.uid()) has no column restriction, and the authenticated role
-- holds table-level UPDATE on public.profiles. is_admin() derives admin authority
-- solely from profiles.role = 'admin'. So any authenticated user could UPDATE
-- their own row setting role = 'admin' (or user_type) and gain god-mode RLS over
-- every org's data and all donor PII, plus access to admin-only Edge functions
-- (admin-force-password, create-managed-user).
--
-- Fix: a BEFORE UPDATE trigger that rejects any change to the authority columns
-- (role, user_type) unless the caller is a platform admin. Privileged and normal
-- callers are unaffected:
--   * admins (is_admin() = true) may still change roles,
--   * service_role / migrations / postgres (auth.uid() IS NULL) are unaffected,
--   * signup (handle_new_user) writes role/user_type on INSERT, not UPDATE,
--   * ordinary self-edits (full_name, avatar_url, phone, ...) never touch the
--     authority columns, so they are never blocked.
--
-- Verified before writing: no legitimate authenticated-user path in src/ updates
-- profiles.role or profiles.user_type via the browser JWT, so this locks nobody
-- out. is_admin() reads the pre-UPDATE committed row, so a non-admin editing
-- their own row correctly evaluates to false and is blocked.
--
-- ESCALATE-class: RLS / authority on a PII table. Apply as a gated deploy and,
-- after applying, verify (a) signup still creates a profile, (b) a real admin can
-- still change a member's role, (c) a non-admin cannot set their own role='admin'.

create or replace function public.enforce_profile_authority_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  -- Only guard the authority columns; ordinary profile edits pass through.
  if (new.role is distinct from old.role
      or new.user_type is distinct from old.user_type) then
    -- Privileged callers (service_role, migrations, postgres) have no auth.uid().
    -- Platform admins are allowed to manage roles. Everyone else is rejected.
    if auth.uid() is not null and not public.is_admin() then
      raise exception
        'Not authorized to change profile role or user_type'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_enforce_profile_authority_columns on public.profiles;
create trigger tr_enforce_profile_authority_columns
  before update on public.profiles
  for each row
  execute function public.enforce_profile_authority_columns();
