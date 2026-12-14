-- 20261123042843_mcp_oauth_resource_audience_hook.sql
--
-- Allocated by: npm run migrations:new -- mcp_oauth_resource_audience_hook
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-mcp-oauth-audience-hook/schema-attestation.md
--   .claude/plans/2026-11-22-mcp-oauth-audience-hook/security-attestation.md
--
-- Extend GoTrue custom access-token hook public.hook_require_sso_access_token(jsonb)
-- for MCP OAuth 2.1 audience isolation (Wave 3, docs/engineering/MCP_OAUTH_DESIGN.md).
--
-- Why:
--   Supabase Auth issues JWTs for both browser sessions and OAuth 2.1 clients from
--   the same issuer, defaulting claims.aud to "authenticated". Without rewriting
--   claims.aud at mint and refresh time, a third-party MCP OAuth token could be
--   replayed directly against PostgREST (/rest/v1/*), Storage, or Realtime as an
--   ordinary browser JWT.
--
-- Behavior:
--   1. Preserves 100% of existing SAML SSO enforcement on verified
--      public.org_sso_domains rows where require_sso = true, before any audience
--      evaluation.
--   2. Extracts non-empty OAuth client_id from event->'claims'->>'client_id' or
--      event->>'client_id'.
--   3. Normal browser and first-party logins carry no OAuth client_id: returns
--      event completely untouched (claims.aud stays "authenticated").
--   4. OAuth 2.1 tokens whose (user_id, client_id) matches an active, unrevoked,
--      undeleted row in public.mcp_oauth_grants rewrite claims.aud exclusively to
--      "https://mindlight.studio/mcp" (stripping "authenticated"), stamp
--      claims.mcp_grant_id, and preserve claims.client_id.
--   5. OAuth 2.1 tokens with NO active grant (missing, revoked, or soft-deleted)
--      fail closed: claims.mcp_grant_id is stripped and claims.aud is rewritten to
--      "https://mindlight.studio/oauth/ungranted" so neither MCP nor PostgREST
--      admits the token.
--
-- Hardening:
--   * SET search_path = '' with fully schema-qualified catalog, auth, and public
--     references.
--   * Preserves exact EXECUTE grant to supabase_auth_admin and REVOKE ALL from
--     PUBLIC, anon, and authenticated (SEC-01, SEC-02, SEC-06, SEC-11 unchanged).
--   * Self-verifying post-condition DO block checks prosecdef, proconfig, and
--     privilege revocations immediately after replacement.
--
-- Additive only: replaces one function in place, zero drops or destructive DDL.
-- No explicit BEGIN/COMMIT so dry-run wrappers stay atomic. No em dashes.

create or replace function public.hook_require_sso_access_token(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_found_user_id uuid;
  v_email text;
  v_provider text;
  v_providers jsonb;
  v_is_sso boolean := false;
  v_client_id text;
  v_grant_id uuid;
  v_claims jsonb;
begin
  if event is null or pg_catalog.jsonb_typeof(event) is distinct from 'object' then
    return event;
  end if;

  if pg_catalog.jsonb_typeof(event #> '{claims,client_id}') = 'string' then
    v_client_id := nullif(pg_catalog.btrim(event #>> '{claims,client_id}'), '');
  end if;
  if v_client_id is null and pg_catalog.jsonb_typeof(event->'client_id') = 'string' then
    v_client_id := nullif(pg_catalog.btrim(event->>'client_id'), '');
  end if;

  v_user_id := (nullif(pg_catalog.btrim(event->>'user_id'), ''))::uuid;
  if v_user_id is null then
    if v_client_id is not null and pg_catalog.jsonb_typeof(event->'claims') = 'object' then
      v_claims := ((event->'claims') - 'mcp_grant_id')
        || pg_catalog.jsonb_build_object('aud', 'https://mindlight.studio/oauth/ungranted');
      return pg_catalog.jsonb_set(event, '{claims}', v_claims, true);
    end if;
    return event;
  end if;

  select u.id, u.email, u.raw_app_meta_data->>'provider', u.raw_app_meta_data->'providers'
    into v_found_user_id, v_email, v_provider, v_providers
  from auth.users u
  where u.id = v_user_id;

  if v_found_user_id is null then
    if v_client_id is not null and pg_catalog.jsonb_typeof(event->'claims') = 'object' then
      v_claims := ((event->'claims') - 'mcp_grant_id')
        || pg_catalog.jsonb_build_object('aud', 'https://mindlight.studio/oauth/ungranted');
      return pg_catalog.jsonb_set(event, '{claims}', v_claims, true);
    end if;
    return event;
  end if;

  -- Mirrors assertSsoAuthenticated in the edge function: GoTrue reports SAML as 'sso' or
  -- 'sso:<provider-uuid>', and which field carries it varies by version.
  if v_email is not null then
    v_is_sso :=
      coalesce(v_provider = 'sso' or v_provider like 'sso:%', false)
      or coalesce(
        exists (
          select 1
          from pg_catalog.jsonb_array_elements_text(coalesce(v_providers, '[]'::jsonb)) p
          where p = 'sso' or p like 'sso:%'
        ),
        false
      );

    if not v_is_sso and public.sso_required_for_email(v_email) then
      raise exception 'sso_required'
        using hint = 'This organisation requires single sign-on.';
    end if;
  end if;

  -- Normal browser and first-party sessions carry no OAuth client_id: leave claims untouched.
  if v_client_id is null then
    return event;
  end if;

  if pg_catalog.jsonb_typeof(event->'claims') is distinct from 'object' then
    return pg_catalog.jsonb_set(
      event,
      '{claims}',
      pg_catalog.jsonb_build_object('aud', 'https://mindlight.studio/oauth/ungranted'),
      true
    );
  end if;

  select g.id
    into v_grant_id
  from public.mcp_oauth_grants g
  where g.user_id = v_user_id
    and g.client_id = v_client_id
    and g.revoked_at is null
    and g.deleted_at is null
  limit 1;

  if v_grant_id is null then
    v_claims := ((event->'claims') - 'mcp_grant_id')
      || pg_catalog.jsonb_build_object('aud', 'https://mindlight.studio/oauth/ungranted');
    return pg_catalog.jsonb_set(event, '{claims}', v_claims, true);
  end if;

  v_claims := (event->'claims')
    || pg_catalog.jsonb_build_object(
      'aud', 'https://mindlight.studio/mcp',
      'mcp_grant_id', v_grant_id::text,
      'client_id', v_client_id
    );
  return pg_catalog.jsonb_set(event, '{claims}', v_claims, true);
exception
  when others then
    -- Re-raise only our own deliberate SSO refusal.
    if sqlerrm = 'sso_required' then
      raise;
    end if;
    -- OAuth client events fail closed on internal fault; browser logins return event untouched.
    if v_client_id is not null and event is not null and pg_catalog.jsonb_typeof(event) = 'object' then
      v_claims := case
        when pg_catalog.jsonb_typeof(event->'claims') = 'object' then (event->'claims') - 'mcp_grant_id'
        else '{}'::jsonb
      end || pg_catalog.jsonb_build_object('aud', 'https://mindlight.studio/oauth/ungranted');
      return pg_catalog.jsonb_set(event, '{claims}', v_claims, true);
    end if;
    return event;
end;
$$;

revoke all on function public.hook_require_sso_access_token(jsonb) from public, anon, authenticated;
grant execute on function public.hook_require_sso_access_token(jsonb) to supabase_auth_admin;

comment on function public.hook_require_sso_access_token(jsonb) is
  'GoTrue custom access-token hook: enforces SAML SSO on verified require_sso domains and rewrites OAuth 2.1 access-token aud exclusively to https://mindlight.studio/mcp (with mcp_grant_id) when an active, unrevoked public.mcp_oauth_grants row matches (user_id, client_id), failing closed for ungranted or revoked OAuth clients while leaving browser sessions untouched.';

do $verify_hook_postconditions$
declare
  v_fn oid := 'public.hook_require_sso_access_token(jsonb)'::pg_catalog.regprocedure;
  v_prosecdef boolean;
  v_proconfig text[];
begin
  select p.prosecdef, p.proconfig
    into v_prosecdef, v_proconfig
  from pg_catalog.pg_proc p
  where p.oid = v_fn;

  if v_prosecdef is distinct from true then
    raise exception 'postcondition failed: hook_require_sso_access_token(jsonb) prosecdef must be true';
  end if;

  if v_proconfig is null or not ('search_path=""' = any(v_proconfig)) then
    raise exception 'postcondition failed: hook_require_sso_access_token(jsonb) search_path must be empty, got %',
      coalesce(pg_catalog.array_to_string(v_proconfig, ', '), '<null>');
  end if;

  if pg_catalog.has_function_privilege('public', v_fn, 'EXECUTE') then
    raise exception 'postcondition failed: PUBLIC still holds EXECUTE on hook_require_sso_access_token(jsonb)';
  end if;

  if pg_catalog.has_function_privilege('anon', v_fn, 'EXECUTE') then
    raise exception 'postcondition failed: anon still holds EXECUTE on hook_require_sso_access_token(jsonb)';
  end if;

  if pg_catalog.has_function_privilege('authenticated', v_fn, 'EXECUTE') then
    raise exception 'postcondition failed: authenticated still holds EXECUTE on hook_require_sso_access_token(jsonb)';
  end if;

  if not pg_catalog.has_function_privilege('supabase_auth_admin', v_fn, 'EXECUTE') then
    raise exception 'postcondition failed: supabase_auth_admin lacks EXECUTE on hook_require_sso_access_token(jsonb)';
  end if;
end;
$verify_hook_postconditions$;
