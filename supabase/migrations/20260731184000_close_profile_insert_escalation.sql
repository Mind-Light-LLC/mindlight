-- 20260731184000_close_profile_insert_escalation.sql
-- SECURITY (CRITICAL): close the INSERT/DELETE path around the 20260701011111
-- authority-column guard.
--
-- PROPOSED. NOT APPLIED. Human-gated (RLS on a PII table, ESCALATE-class).
-- APPLIED TO PRODUCTION. The line above was true when written and is kept for
-- history. Confirmed 2026-08-03 by ledger (supabase_migrations.schema_migrations
-- carries version 20260731184000) and BY OBJECT, which is the stronger proof:
--   * has_table_privilege('authenticated','public.profiles','INSERT') is false,
--     and DELETE and TRUNCATE with it. Only step A below revokes those.
--   * the FOR ALL policy "Users can manage their own profile" is gone, replaced
--     by the SELECT and UPDATE pair that step B creates.
--   * pg_get_triggerdef(tr_enforce_profile_authority_columns) reads BEFORE
--     INSERT OR UPDATE. It was UPDATE-only until step C.
-- 2026-08-03 is the confirmation date. The ledger has no applied-at column, so
-- the date this was actually applied is not recoverable from it.
--
-- What 20260701011111 fixed: a BEFORE UPDATE trigger blocks changes to
-- profiles.role / profiles.user_type. That migration reasoned "signup writes
-- role on INSERT, not UPDATE" and scoped the trigger to UPDATE only.
--
-- What it missed: the policy "Users can manage their own profile" is FOR ALL
-- to {public} with USING/WITH CHECK (id = auth.uid()), and both anon and
-- authenticated hold table-level INSERT, DELETE and TRUNCATE. The attacker
-- therefore never needs UPDATE:
--
--   1. sign up through the public self-serve flow
--      -> handle_new_user creates profiles row, role='community'
--   2. delete from profiles where id = auth.uid()
--      -> allowed: FOR ALL policy USING (id = auth.uid()) + DELETE grant.
--         tr_audit_profiles does not block it and does not even log it,
--         because log_admin_action only records when is_admin() is already true
--   3. insert into profiles (id, role, user_type)
--        values (auth.uid(), 'admin', 'platform_admin')
--      -> allowed: WITH CHECK only tests id; profiles_role_check permits
--         'admin'; profiles_user_type_check permits 'platform_admin';
--         tr_enforce_profile_authority_columns is BEFORE UPDATE, so it
--         never fires on INSERT
--
-- Result: is_admin() = true. That opens the is_admin() god-mode policy on
-- profiles, get_admin_unified_financials (the whole cross-entity ledger), every
-- other is_admin()/is_platform_admin()-gated policy, and the admin-only Edge
-- functions named in 20260701011111 (admin-force-password, create-managed-user).
--
-- Fix, three independent layers so no single mistake re-opens it:
--   A. remove the grants the browser roles never needed
--   B. replace the FOR ALL policy with explicit SELECT + UPDATE
--   C. extend the authority guard to INSERT as well as UPDATE
--
-- Verified before writing: src/api/domains/profile.ts exposes get/update/query/
-- list only. No client path inserts or deletes a profiles row, so A and B lock
-- nobody out. handle_new_user is SECURITY DEFINER and runs with auth.uid() null,
-- so C does not break signup.
--
-- ---------------------------------------------------------------------------
-- RE-VERIFIED 2026-07-31 against the live database (project zdcbqrqriawuutsbambd)
-- before committing. All three premises still hold:
--
--   1. pg_policy: "Users can manage their own profile" is still polcmd='*'
--      (FOR ALL) with polroles=NULL (PUBLIC), USING and WITH CHECK both
--      "(id = ( SELECT auth.uid() AS uid))".
--   2. information_schema.role_table_grants: anon AND authenticated both still
--      hold DELETE, INSERT, TRUNCATE and UPDATE on public.profiles.
--   3. pg_get_triggerdef: "CREATE TRIGGER tr_enforce_profile_authority_columns
--      BEFORE UPDATE ON public.profiles FOR EACH ROW" -- still UPDATE-only.
--   4. profiles_role_check still permits 'admin'; profiles_user_type_check
--      still permits 'platform_admin'.
--   5. handle_new_user still inserts role='community', user_type='donor', so
--      the INSERT branch below matches the real signup defaults exactly.
--   6. Re-grepped src/ and api/ for a client-side profiles insert/delete: none.
--      The lockout analysis above still stands.
--
-- Could this lock out a legitimate flow? No. Checked:
--   * signup: handle_new_user is SECURITY DEFINER, invoked from the auth.users
--     trigger with no request JWT, so auth.uid() is null -> allowed by C.
--   * self-edit (name, avatar, phone): does not touch role/user_type -> C is
--     inert, and the new UPDATE policy is the same predicate as the old one.
--   * admin role management: is_admin() is true -> allowed by C.
--   * service-role / Edge writes: bypass RLS and have auth.uid() null.
-- ---------------------------------------------------------------------------

begin;

-- A. The browser roles need SELECT and UPDATE on profiles. Nothing else.
--    TRUNCATE is the sharpest of these: it is not subject to RLS at all.
revoke insert, delete, truncate on public.profiles from authenticated;
revoke insert, delete, truncate, update on public.profiles from anon;

-- B. Split the FOR ALL self-manage policy into the two verbs actually used.
--    The old policy was FOR ALL TO public, which silently carried INSERT/DELETE.
drop policy if exists "Users can manage their own profile" on public.profiles;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- C. Guard the authority columns on INSERT as well as UPDATE.
--    TG_OP branch is required: OLD is not assigned during an INSERT trigger.
create or replace function public.enforce_profile_authority_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  changing_authority boolean;
begin
  if tg_op = 'INSERT' then
    -- Only the signup defaults may be self-assigned. Anything else is an
    -- attempt to mint authority at row-creation time.
    changing_authority := (new.role is distinct from 'community')
                       or (new.user_type is distinct from 'donor');
  else
    changing_authority := (new.role is distinct from old.role)
                       or (new.user_type is distinct from old.user_type);
  end if;

  if changing_authority then
    -- Privileged callers (service_role, migrations, postgres, and the
    -- handle_new_user signup trigger) have no auth.uid(). Platform admins may
    -- manage roles. Everyone else is rejected.
    if auth.uid() is not null and not public.is_admin() then
      raise exception
        'Not authorized to set profile role or user_type'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tr_enforce_profile_authority_columns on public.profiles;
create trigger tr_enforce_profile_authority_columns
  before insert or update on public.profiles
  for each row
  execute function public.enforce_profile_authority_columns();

commit;

-- Post-apply verification (run all four):
--   1. signup still creates a profile with role='community'
--   2. a real admin can still change a member's role
--   3. a non-admin cannot UPDATE their own role to 'admin'   -> 42501
--   4. a non-admin cannot DELETE their profile row and re-INSERT it as
--      'admin'  -> DELETE now fails on missing privilege, and the INSERT
--      would fail on the trigger even if the grant came back
