-- DB-03 (breach map 2026-10-11, high): any active nonprofit_admins row, role
-- `member` included, can UPDATE every column of its own `nonprofits` row.
-- nonprofits_update_authenticated_norm (the only permissive UPDATE policy for
-- authenticated, read live with `npm run rls:truth -- public.nonprofits`)
-- admits owner, platform admin, or any active nonprofit_admins row, and
-- authenticated holds table-level UPDATE. So a member can set plan_type,
-- trial_ends_at, subscription_status, ai_policy (claim_agent_credit reads
-- plan_type, trial_ends_at and ai_policy to size the Phil quota: unlimited
-- spend), verification_status, trust_score, financial_grade,
-- transparency_tier, stripe_account_id, charges_enabled and the rest.
--
-- The fix is a BEFORE UPDATE guard, the same shape as
-- enforce_profile_authority_columns on profiles and
-- enforce_nonprofit_owner_column here: a change to an authority column is
-- refused unless the writer is privileged. The policy is not narrowed, so the
-- `_norm` hazard does not apply, and every legitimate profile edit keeps
-- working.
--
-- WHO IS PRIVILEGED. The guard is SECURITY INVOKER on purpose, so
-- current_user is the role actually performing the UPDATE:
--   authenticated / anon  -> a browser or user-JWT write: refused unless
--                            public.is_admin() (platform admin)
--   service_role          -> edge functions (stripe-api, webhook handler,
--                            verify-organization, nonprofit-api): allowed
--   postgres              -> migrations, cron, and SECURITY DEFINER functions
--                            such as update_nonprofit_donation_stats, which a
--                            donor's insert fires with that donor's JWT still
--                            set: allowed. A definer guard would see postgres
--                            for every caller and could not tell these apart.
--
-- Writers checked before writing this (2026-10-11): every edge-function write
-- of these columns uses the service-role client; every SQL function that
-- updates nonprofits is SECURITY DEFINER; no browser path writes any of them.
-- The one browser write that names one, useWsVerifyHandlers.ts setting
-- verification_status = 'in_review', already fails today on
-- nonprofits_verification_status_check, which does not allow 'in_review'.
-- allow_donations, status, is_hidden and the profile, intake and settings
-- columns stay owner-editable; they are not on the list.
--
-- Not done: `REVOKE UPDATE (cols) FROM authenticated`. authenticated holds
-- UPDATE at TABLE level, and Postgres ignores a column revoke while a table
-- grant stands, so that statement would change nothing. Swapping the table
-- grant for a 160-column grant would also refuse every column a future
-- migration adds until it is granted by hand. The trigger is the control.
--
-- No em dashes.

create or replace function public.enforce_nonprofit_authority_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  changed text[] := array[]::text[];
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if coalesce(public.is_admin(), false) then
    return new;
  end if;

  if new.plan_type is distinct from old.plan_type then changed := array_append(changed, 'plan_type'); end if;
  if new.subscription_status is distinct from old.subscription_status then changed := array_append(changed, 'subscription_status'); end if;
  if new.trial_ends_at is distinct from old.trial_ends_at then changed := array_append(changed, 'trial_ends_at'); end if;
  if new.ai_policy is distinct from old.ai_policy then changed := array_append(changed, 'ai_policy'); end if;
  if new.phil_memory_addon_bytes is distinct from old.phil_memory_addon_bytes then changed := array_append(changed, 'phil_memory_addon_bytes'); end if;
  if new.verification_status is distinct from old.verification_status then changed := array_append(changed, 'verification_status'); end if;
  if new.verification_date is distinct from old.verification_date then changed := array_append(changed, 'verification_date'); end if;
  if new.trust_score is distinct from old.trust_score then changed := array_append(changed, 'trust_score'); end if;
  if new.financial_grade is distinct from old.financial_grade then changed := array_append(changed, 'financial_grade'); end if;
  if new.transparency_tier is distinct from old.transparency_tier then changed := array_append(changed, 'transparency_tier'); end if;
  if new.quality_score is distinct from old.quality_score then changed := array_append(changed, 'quality_score'); end if;
  if new.quality_tier is distinct from old.quality_tier then changed := array_append(changed, 'quality_tier'); end if;
  if new.is_priority is distinct from old.is_priority then changed := array_append(changed, 'is_priority'); end if;
  if new.stripe_account_id is distinct from old.stripe_account_id then changed := array_append(changed, 'stripe_account_id'); end if;
  if new.stripe_customer_id is distinct from old.stripe_customer_id then changed := array_append(changed, 'stripe_customer_id'); end if;
  if new.charges_enabled is distinct from old.charges_enabled then changed := array_append(changed, 'charges_enabled'); end if;
  if new.charges_submitted is distinct from old.charges_submitted then changed := array_append(changed, 'charges_submitted'); end if;
  if new.total_donations_received is distinct from old.total_donations_received then changed := array_append(changed, 'total_donations_received'); end if;
  if new.donation_count is distinct from old.donation_count then changed := array_append(changed, 'donation_count'); end if;

  if cardinality(changed) > 0 then
    raise exception 'Not authorized to change organization billing, verification or trust fields: %',
      array_to_string(changed, ', ')
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.enforce_nonprofit_authority_columns() is
  'DB-03 (2026-10-11): refuses a user-JWT change to nonprofits billing, quota, verification, trust and Stripe columns unless public.is_admin(). service_role, postgres and SECURITY DEFINER callers pass. SECURITY INVOKER so current_user names the real writer.';

-- Invoked only by the trigger mechanism, which does not check EXECUTE.
revoke all on function public.enforce_nonprofit_authority_columns() from public, anon, authenticated;

drop trigger if exists tr_enforce_nonprofit_authority_columns on public.nonprofits;
create trigger tr_enforce_nonprofit_authority_columns
  before update on public.nonprofits
  for each row
  execute function public.enforce_nonprofit_authority_columns();
