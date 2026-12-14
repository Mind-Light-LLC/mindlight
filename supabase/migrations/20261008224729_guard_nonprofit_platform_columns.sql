-- 20261008224729_guard_nonprofit_platform_columns.sql
--
-- Allocated by: npm run migrations:new -- guard_nonprofit_platform_columns
--
-- SEC-NONPROFIT-PLATFORM-COLS-01: an org admin could repoint donation payouts,
-- switch on donations, and mark the org verified, from the browser.
--
-- Live read 2026-10-08 (pg_policy, information_schema grants, pg_trigger):
--   * authenticated holds table-level UPDATE on public.nonprofits, so every column,
--     including stripe_account_id, charges_enabled, verification_status,
--     stripe_customer_id, plan_type and subscription_status.
--   * nonprofits_update_authenticated_norm (the only UPDATE policy) admits
--     is_admin(), owner_id = auth.uid(), and any ACTIVE nonprofit_admins row, on
--     USING and WITH CHECK.
--   * The only BEFORE UPDATE guard is tr_enforce_nonprofit_owner_column, which
--     protects owner_id and nothing else (20260731185500, see also the note in
--     20261005180415).
--   So an org admin could:
--     - write stripe_account_id = another connected account, and every donation
--       checkout routes transfer_data.destination there;
--     - write charges_enabled = true and verification_status = 'fully_verified',
--       passing assertNonprofitCanReceiveDonations without Connect onboarding or
--       verification;
--     - write stripe_customer_id = another customer's id, which then passes
--       requireCustomerOwnership in stripe-api and opens that customer's saved
--       cards and billing portal;
--     - write plan_type or subscription_status and take a paid plan for free.
--
-- Who legitimately writes these columns (read 2026-10-08):
--   * Edge functions holding the service-role key: stripe-api connect-account and
--     connect-account-status, the Stripe webhook, verify-organization,
--     nonprofit-api claimWorkspace. auth.uid() is null there.
--   * No database function updates them (pg_proc scan, 0 rows).
--   * The browser writes allow_donations (Settings > Giving toggle, GoLiveGates),
--     which stays writable: RLS already limits it to the owner and active admins,
--     and the donation gate still needs charges_enabled and verification, which
--     are now platform-only. The browser also writes verification_status =
--     'in_review' when workspace verification finishes; that value already fails
--     nonprofits_verification_status_check on prod, so nothing that works today
--     stops working here.
--
-- The guard compares OLD and NEW with IS DISTINCT FROM, so a client that sends the
-- whole row back unchanged still saves. Privileged callers are the three the owner
-- guard admits: no auth.uid() (service role, migrations, cron), the service_role
-- JWT, and platform admins (is_admin()). There is no INSERT grant to authenticated
-- on this table (read 2026-10-08), so UPDATE is the one verb to watch.
--
-- RED-tier: additive (one function, one trigger). Not applied to prod by this cell.

begin;

create or replace function public.enforce_nonprofit_platform_columns()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  privileged boolean;
begin
  -- is_admin() returns NULL for a caller with no profile row; coalesce fails closed.
  privileged := auth.uid() is null
                or coalesce(auth.role(), '') = 'service_role'
                or coalesce(public.is_admin(), false);
  if privileged then
    return new;
  end if;

  if new.stripe_account_id is distinct from old.stripe_account_id
     or new.charges_enabled is distinct from old.charges_enabled
     or new.charges_submitted is distinct from old.charges_submitted
     or new.verification_status is distinct from old.verification_status
     or new.verification_date is distinct from old.verification_date
     or new.stripe_customer_id is distinct from old.stripe_customer_id
     or new.plan_type is distinct from old.plan_type
     or new.subscription_status is distinct from old.subscription_status
  then
    raise exception
      'Payment, verification and plan fields are set by Mind Light, not by an organization update'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Functions in public are born executable by PUBLIC, anon and authenticated. A
-- trigger function needs no EXECUTE grant to fire, so nobody keeps one.
revoke all on function public.enforce_nonprofit_platform_columns() from public, anon, authenticated;

drop trigger if exists tr_enforce_nonprofit_platform_columns on public.nonprofits;
create trigger tr_enforce_nonprofit_platform_columns
  before update on public.nonprofits
  for each row execute function public.enforce_nonprofit_platform_columns();

commit;
