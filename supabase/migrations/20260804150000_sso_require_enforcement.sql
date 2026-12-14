-- Make require_sso binding instead of advisory.
--
-- Before this migration, require_sso changed what the login FORM offered and nothing else.
-- Anyone who knew the password endpoint could still reach it, so the product claim "we can
-- enforce SSO for your domain" was false. GoTrue owns the password endpoint, so the only way
-- to refuse a grant is a Supabase Auth Hook.
--
-- Two hooks, because one is not enough and the reason matters:
--
--   password_verification_attempt  fires only on password grants. It is the clean, targeted
--                                  refusal with a message the user can act on.
--   custom_access_token            fires on EVERY token issuance, so it is the only thing that
--                                  also covers magic links and email OTP. Without it, an org
--                                  that required SSO could still be entered with a one-time
--                                  code, which is the same bypass wearing a different hat.
--
-- Blast radius, stated plainly because it drove the design: custom_access_token sits in front of
-- every session in the product. A hook that raises there stops ALL logins, not just the ones it
-- means to stop. So both hooks swallow their own exceptions and fall through to "allow". The
-- failure mode is that enforcement quietly does not apply, never that the platform locks itself
-- out. An attacker cannot reach that path deliberately: the inputs are supplied by GoTrue after
-- authentication, not by the caller.

-- ---------------------------------------------------------------------------
-- Shared predicate. Kept separate so both hooks decide identically; two copies of this rule
-- would eventually disagree, and the one that drifted would be the one nobody tested.
-- ---------------------------------------------------------------------------
create or replace function public.sso_required_for_email(p_email text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1
    from public.org_sso_domains d
    where d.domain = lower(split_part(coalesce(p_email, ''), '@', 2))
      and d.deleted_at is null          -- a revoked domain enforces nothing
      and d.verified_at is not null     -- an unproven domain cannot lock anyone out
      and d.sso_provider_id is not null -- nor can one with no IdP to send them to
      and d.require_sso
  );
$$;

revoke all on function public.sso_required_for_email(text) from public, anon, authenticated;
grant execute on function public.sso_required_for_email(text) to supabase_auth_admin;

comment on function public.sso_required_for_email(text) is
  'True when this address belongs to a live, DNS-verified domain with a registered IdP that has require_sso set. Auth-hook use only; not granted to browser roles.';

-- ---------------------------------------------------------------------------
-- Hook 1: refuse the password grant.
--
-- Event shape from GoTrue: { "user_id": uuid, "valid": bool }. The address is NOT in the event,
-- so it is read from auth.users by id. That is the right direction anyway: an address supplied
-- in the payload would be a value to spoof.
-- ---------------------------------------------------------------------------
create or replace function public.hook_password_verification_attempt(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_email text;
begin
  -- Let GoTrue handle a wrong password itself. This hook only decides whether a CORRECT
  -- password is an acceptable way in, so a failed attempt short-circuits untouched.
  if coalesce((event->>'valid')::boolean, false) is not true then
    return jsonb_build_object('decision', 'continue');
  end if;

  select u.email into v_email
  from auth.users u
  where u.id = (event->>'user_id')::uuid;

  if v_email is not null and public.sso_required_for_email(v_email) then
    return jsonb_build_object(
      'decision', 'reject',
      'message', 'Your organisation requires single sign-on. Use the sign-in with your organisation option instead of a password.'
    );
  end if;

  return jsonb_build_object('decision', 'continue');
exception
  when others then
    -- Allow rather than lock the product out. See the blast-radius note in the header.
    return jsonb_build_object('decision', 'continue');
end;
$$;

revoke all on function public.hook_password_verification_attempt(jsonb) from public, anon, authenticated;
grant execute on function public.hook_password_verification_attempt(jsonb) to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- Hook 2: the catch-all that closes magic links and OTP.
--
-- Must RETURN the event's claims untouched in the allow case. A custom-access-token hook that
-- returns anything else rewrites the token, so this one is written to be a no-op on every path
-- except the single case it exists to stop.
--
-- An SSO session is always allowed through, including on refresh. Checking the provider rather
-- than only the domain is what keeps this from rejecting the very sessions it is meant to force.
-- ---------------------------------------------------------------------------
create or replace function public.hook_require_sso_access_token(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_email text;
  v_provider text;
  v_providers jsonb;
  v_is_sso boolean := false;
begin
  select u.email, u.raw_app_meta_data->>'provider', u.raw_app_meta_data->'providers'
    into v_email, v_provider, v_providers
  from auth.users u
  where u.id = (event->>'user_id')::uuid;

  if v_email is null then
    return event;
  end if;

  -- Mirrors assertSsoAuthenticated in the edge function: GoTrue reports SAML as 'sso' or
  -- 'sso:<provider-uuid>', and which field carries it varies by version.
  v_is_sso :=
    coalesce(v_provider = 'sso' or v_provider like 'sso:%', false)
    or coalesce(
      exists (
        select 1
        from jsonb_array_elements_text(coalesce(v_providers, '[]'::jsonb)) p
        where p = 'sso' or p like 'sso:%'
      ),
      false
    );

  if not v_is_sso and public.sso_required_for_email(v_email) then
    raise exception 'sso_required'
      using hint = 'This organisation requires single sign-on.';
  end if;

  return event;
exception
  when others then
    -- Re-raise only our own deliberate refusal. Anything else is an internal fault and must
    -- not become a sign-in outage, so the token is issued unchanged.
    if sqlerrm = 'sso_required' then
      raise;
    end if;
    return event;
end;
$$;

revoke all on function public.hook_require_sso_access_token(jsonb) from public, anon, authenticated;
grant execute on function public.hook_require_sso_access_token(jsonb) to supabase_auth_admin;

-- supabase_auth_admin must be able to read the table the predicate consults. RLS on
-- org_sso_domains would otherwise hide every row from it and the predicate would return false
-- for everyone, which is a silently disabled control rather than a visible failure.
grant usage on schema public to supabase_auth_admin;
grant select on public.org_sso_domains to supabase_auth_admin;
