-- 20261004103940_revoke_profile_stripe_customer_update.sql
--
-- Allocated by: npm run migrations:new -- revoke_profile_stripe_customer_update
--
-- ============================================================================
-- profiles.stripe_customer_id becomes server-owned (security finding C3)
-- ============================================================================
-- RED TIER. A grant change on a PII table that carries a payment identity. It
-- may land in release; it is applied to production only by Dishant, and then
-- verified by object (POST-APPLY below), never by the ledger.
--
-- WHY
--   Read on production 2026-10-04
--   (.claude/plans/stripe-customer-guard/schema-attestation.md):
--     * authenticated holds TABLE-LEVEL UPDATE on public.profiles
--       (acl authenticated=rwxtm), so every column is writable, including
--       stripe_customer_id (has_column_privilege(... 'UPDATE') = true);
--     * profiles_update_authenticated_norm admits is_admin() OR id = auth.uid()
--       in both USING and WITH CHECK, so every signed-in user can update their
--       own row;
--     * the only column guard, tr_enforce_profile_authority_columns, covers
--       role and user_type, nothing else.
--   Every donor-side Stripe gate reads profiles.stripe_customer_id as proof
--   that the caller owns a Stripe customer (stripe-api/lib/auth.ts:68,
--   stripe-api/index.ts:622, get-invoices/index.ts:32), and account-erasure
--   deletes the customer it names (account-erasure/lib/erasureStore.ts:122).
--   So any signup could copy an organization's customer id into their own
--   profile and then list that organization's cards, open its billing portal,
--   or charge its saved card through checkout.
--
--   Nothing legitimate writes the column from a browser: git grep finds no
--   write to profiles.stripe_customer_id under src/ or api/, and no server
--   code writes it either today (the Stripe writers target nonprofits and
--   film_clients). Production holds 0 profiles with a non-null value and 0
--   profiles whose value matches a nonprofit's, so nothing has been laundered
--   yet and nothing is lost.
--
-- WHAT
--   1. Grants. A column-level REVOKE alone does nothing while a table-level
--      UPDATE grant stands, so the table-level UPDATE is revoked from
--      authenticated (and from anon, which holds none; re-asserted) and UPDATE
--      is granted back on the self-descriptive columns only. stripe_customer_id
--      is revoked by name as well, so the intent reads in the catalog.
--      Granted back (what a person legitimately edits about themselves):
--        updated_at, username, full_name, first_name, last_name, avatar_url,
--        website, phone, job_title, date_of_birth, causes, zip_code,
--        donation_range, engagement_styles, preferred_locale,
--        fallback_locales, preferred_channel, map_tour_seen_at
--      The browser writers on release, read from code: useMyProfileSection
--      (full_name, phone, job_title, avatar_url), localization.ts
--      (preferred_locale, fallback_locales), discoveryMapTourStorage
--      (map_tour_seen_at), PhilViewContent (job_title). The rest are the
--      person's own descriptive fields with no authority attached.
--      NOT granted, because the server or a SECURITY DEFINER function owns
--      them and a self-write would forge something:
--        id, email (synced from auth.users by sync_profile_email_from_auth),
--        role and user_type (authority; already guarded by trigger),
--        nonprofit_id (workspace link, set by nonprofit-api on the service
--        role), stripe_customer_id (this finding), phone_number,
--        phone_verified_at (set by verify-phone on the service role),
--        account_intent (set by the set_account_intent definer RPC).
--      A column added to profiles later is not writable by authenticated until
--      a migration grants it, so this fails closed.
--      service_role keeps its table-level grant (arwdDxtm) untouched, so every
--      edge function that writes profiles on the service role keeps working,
--      and the four definer functions that write profiles (handle_new_user,
--      resolve_user_identity, sync_profile_email_from_auth, set_account_intent)
--      run as their owner and are unaffected.
--   2. A guard that survives a future re-grant. The repo has shipped
--      born-open grants before (default ACLs grant authenticated ALL on new
--      relations), so a later "grant update on profiles" would silently reopen
--      this. public.enforce_profile_billing_identity(), fired BEFORE INSERT OR
--      UPDATE OF stripe_customer_id, refuses any change to the column when the
--      statement runs as anon or authenticated (SQLSTATE 42501). It is
--      SECURITY INVOKER, so current_user is the PostgREST role of the request;
--      service_role, postgres and definer functions pass. Platform admins are
--      refused too: they reach the table as authenticated, and no admin
--      surface sets this column.
--   3. Post-conditions. The transaction refuses to commit unless authenticated
--      holds no UPDATE on stripe_customer_id and no table-level UPDATE, still
--      holds UPDATE on full_name, service_role still holds UPDATE on
--      stripe_customer_id, and the guard trigger is enabled.
--
-- PRE-EXISTING, NOT CHANGED HERE (recorded in the attestation's Findings)
--   useMyProfileSection also sends department, birth_date,
--   emergency_contact_name and emergency_contact_phone, which do not exist on
--   production, so that save already fails with a schema-cache error. This
--   migration does not change that outcome.
--
-- POST-APPLY (by object, on production)
--   1. select has_column_privilege('authenticated','public.profiles',
--        'stripe_customer_id','UPDATE');                       -> false
--      select has_table_privilege('authenticated','public.profiles','UPDATE');
--                                                              -> false
--      select has_column_privilege('authenticated','public.profiles',
--        'full_name','UPDATE');                                -> true
--   2. pg_get_triggerdef shows tr_enforce_profile_billing_identity BEFORE
--      INSERT OR UPDATE OF stripe_customer_id.
--   3. As a signed-in non-admin, in a rolled-back transaction:
--        update public.profiles set stripe_customer_id = 'cus_x'
--         where id = auth.uid();                               -> 42501
--      and the same user updating full_name still succeeds.
--   4. npm run types:supabase (no column changed; no type change expected).

begin;

-- 1. Grants -------------------------------------------------------------------
revoke update on table public.profiles from anon;
revoke update on table public.profiles from authenticated;
revoke update (stripe_customer_id) on table public.profiles from anon, authenticated;

grant update (
  updated_at,
  username,
  full_name,
  first_name,
  last_name,
  avatar_url,
  website,
  phone,
  job_title,
  date_of_birth,
  causes,
  zip_code,
  donation_range,
  engagement_styles,
  preferred_locale,
  fallback_locales,
  preferred_channel,
  map_tour_seen_at
) on table public.profiles to authenticated;

-- 2. Guard --------------------------------------------------------------------
create or replace function public.enforce_profile_billing_identity()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.stripe_customer_id is not null then
        raise exception 'profiles.stripe_customer_id is set by the server only'
          using errcode = '42501';
      end if;
    elsif new.stripe_customer_id is distinct from old.stripe_customer_id then
      raise exception 'profiles.stripe_customer_id is set by the server only'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

comment on function public.enforce_profile_billing_identity() is
  'Refuses any write to profiles.stripe_customer_id from anon or authenticated. '
  'The column is proof of Stripe customer ownership for donor billing, so only '
  'the service role may set it. See 20261004103940.';

-- A trigger function is not callable over PostgREST, but functions are born
-- executable by PUBLIC and the default ACL; revoke so SEC-02 has nothing to count.
revoke all on function public.enforce_profile_billing_identity() from public, anon, authenticated;

drop trigger if exists tr_enforce_profile_billing_identity on public.profiles;
create trigger tr_enforce_profile_billing_identity
  before insert or update of stripe_customer_id on public.profiles
  for each row
  execute function public.enforce_profile_billing_identity();

comment on column public.profiles.stripe_customer_id is
  'Donor-side Stripe customer. Server-owned: written only by the service role. '
  'authenticated holds no UPDATE on it and tr_enforce_profile_billing_identity '
  'refuses anon and authenticated writes.';

-- 3. Post-conditions ----------------------------------------------------------
do $$
begin
  if has_column_privilege('authenticated', 'public.profiles', 'stripe_customer_id', 'UPDATE') then
    raise exception 'post-condition: authenticated still holds UPDATE on profiles.stripe_customer_id';
  end if;
  if has_column_privilege('authenticated', 'public.profiles', 'stripe_customer_id', 'INSERT') then
    raise exception 'post-condition: authenticated holds INSERT on profiles.stripe_customer_id';
  end if;
  if has_table_privilege('authenticated', 'public.profiles', 'UPDATE') then
    raise exception 'post-condition: authenticated still holds table-level UPDATE on profiles';
  end if;
  if has_table_privilege('anon', 'public.profiles', 'UPDATE') then
    raise exception 'post-condition: anon holds UPDATE on profiles';
  end if;
  if not has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE') then
    raise exception 'post-condition: authenticated lost UPDATE on profiles.full_name';
  end if;
  if not has_column_privilege('service_role', 'public.profiles', 'stripe_customer_id', 'UPDATE') then
    raise exception 'post-condition: service_role lost UPDATE on profiles.stripe_customer_id';
  end if;
  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.profiles'::regclass
       and tgname = 'tr_enforce_profile_billing_identity'
       and tgenabled = 'O'
  ) then
    raise exception 'post-condition: tr_enforce_profile_billing_identity is missing or disabled';
  end if;
end $$;

commit;
