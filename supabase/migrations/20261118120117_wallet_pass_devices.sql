-- 20261118120117_wallet_pass_devices.sql
--
-- Allocated by: npm run migrations:new -- wallet_pass_devices (dry run on
-- 2026-11-18; version re-checked free across every worktree and the live
-- ledger before the file was written).
--
-- Apple Wallet device registrations for eligibility passes. Apple's PassKit web
-- service registers a device for a pass serial with a push token; when staff
-- revoke or renew the pass, the wallet-pass edge function pushes those devices
-- so Wallet fetches the latest pass. Depends on public.eligibility_passes from
-- 20261118074855_case_management_core.sql, so it applies after that file.
--
-- Who can reach it: only the wallet-pass edge function, as service_role, after
-- it checks the pass's own ApplePass authentication token. No browser access:
-- anon and authenticated hold no privilege and have no policy. A push token is
-- a device address, not a credential, and it never leaves the service role.
--
-- Born-open: the public default ACL grants authenticated (and, for
-- supabase_admin objects, anon) every privilege on new tables. The REVOKEs
-- below are the load-bearing lines.
--
-- Additive only. RLS on. Every policy names its role. No backfill.

begin;

create table if not exists public.wallet_pass_devices (
  id                uuid primary key default gen_random_uuid(),
  nonprofit_id      text not null references public.nonprofits(id) on delete cascade,
  tenant_id         text not null generated always as (nonprofit_id) stored,
  device_library_id text not null check (device_library_id ~ '^[A-Za-z0-9._-]{1,128}$'),
  push_token        text not null check (push_token ~ '^[0-9A-Fa-f]{16,200}$'),
  serial            text not null references public.eligibility_passes(serial) on delete cascade,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint wallet_pass_devices_device_serial_key unique (device_library_id, serial)
);
comment on table public.wallet_pass_devices is
  'Apple Wallet devices registered for an eligibility pass through the PassKit web service. nonprofit_id is copied from the pass by trigger, never supplied. Written and read only by the wallet-pass edge function (service_role). Deleted with the pass; an unregistered device is soft deleted and revived on re-registration.';

create index if not exists idx_wallet_pass_devices_serial on public.wallet_pass_devices (serial) where deleted_at is null;

-- The organization always comes from the pass, so a registration can never be
-- filed under another org. Runs as the caller (service_role).
create or replace function _internal.wallet_pass_devices_fill_org()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select p.nonprofit_id into new.nonprofit_id
  from public.eligibility_passes p
  where p.serial = new.serial;
  if new.nonprofit_id is null then
    raise exception 'wallet_pass_devices: unknown pass serial' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
revoke all on function _internal.wallet_pass_devices_fill_org() from public;
revoke all on function _internal.wallet_pass_devices_fill_org() from anon;
revoke all on function _internal.wallet_pass_devices_fill_org() from authenticated;

drop trigger if exists wallet_pass_devices_fill_org on public.wallet_pass_devices;
create trigger wallet_pass_devices_fill_org before insert or update of serial, nonprofit_id
  on public.wallet_pass_devices
  for each row execute function _internal.wallet_pass_devices_fill_org();

drop trigger if exists set_wallet_pass_devices_updated_at on public.wallet_pass_devices;
create trigger set_wallet_pass_devices_updated_at before update on public.wallet_pass_devices
  for each row execute function public.update_updated_at_column();

revoke all on public.wallet_pass_devices from public;
revoke all on public.wallet_pass_devices from anon;
revoke all on public.wallet_pass_devices from authenticated;
grant select, insert, update, delete on public.wallet_pass_devices to service_role;

alter table public.wallet_pass_devices enable row level security;

drop policy if exists wallet_pass_devices_service_all on public.wallet_pass_devices;
create policy wallet_pass_devices_service_all on public.wallet_pass_devices
  for all to service_role using (true) with check (true);

commit;
