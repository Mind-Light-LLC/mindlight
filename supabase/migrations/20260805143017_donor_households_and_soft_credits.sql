-- Donor households, household membership, and donation soft credits.
--
-- Why this exists
--   Two donor-CRM table stakes the workspace could not express at all.
--
--   1. HOUSEHOLDS. A married couple who each give under their own email are two
--      rows in the donor directory, so they are thanked twice, mailed twice, and
--      counted as two donors in every roll-up. Every donor CRM on the market
--      groups them. This adds the grouping as recorded data (a household with
--      members) rather than as a guess, because no heuristic on shared surname
--      or shared address is safe enough to silently merge two humans' giving.
--
--   2. SOFT CREDITS. When a donor-advised fund, an employer match, or a family
--      foundation writes the check, the money is legally that entity's gift but
--      the RELATIONSHIP belongs to the person who caused it. Development teams
--      need to credit that person without altering the recorded gift. A soft
--      credit is ATTRIBUTION ONLY: it never mutates public.donations, it never
--      changes a financial total, and the reporting layer counts each donation
--      exactly once no matter how many people are credited for it.
--
-- The donor key contract (why donor_key is text and not a foreign key)
--   There is no donors table. The directory derives one aggregate donor per
--   normalized identity in src/features/donors/hooks/useDonorList.ts: lowercased
--   trimmed donor_email when present, else 'name:' + lowercased trimmed
--   donor_name, else the literal 'anonymous', and 'crm_<lgl_constituent_id|id>'
--   for a crm_contacts row that matched no gift. That derived string is the only
--   stable donor identity this product has, so it is what membership and soft
--   credits key on. crm_contact_id rides alongside as a nullable convenience
--   pointer for the 78 contacts that carry a real email; it is deliberately NOT
--   a foreign key, because a donor who exists only in public.donations has no
--   crm_contacts row at all and must still be groupable.
--
-- What each column does
--   donor_households
--     - nonprofit_id       Org scope. Drives RLS via _internal.is_member_of_tenant.
--     - tenant_id          Generated from nonprofit_id, per the row contract.
--     - name               Human label ("The Alvarez Family"). Never derived.
--     - primary_donor_key  Which member is the salutation and mailing target. A
--                          plain text pointer, not a constraint, so removing a
--                          member can never orphan or block the household row.
--     - created_by         auth.uid() of the creator, for provenance.
--   donor_household_members
--     - household_id       Parent. ON DELETE CASCADE: deleting a household drops
--                          its membership rows and nothing else. No donation, no
--                          contact, and no gift record is touched.
--     - donor_key          The derived donor identity described above.
--     - crm_contact_id     Nullable pointer, see the donor key contract.
--     - member_role        primary | spouse | member. CHECKed.
--   donation_soft_credits
--     - donation_id        The gift being attributed. ON DELETE CASCADE so a
--                          deleted gift cannot leave a credit pointing at
--                          nothing. This is the ONLY reference to donations and
--                          it is read-only in every direction: no trigger, no
--                          policy, and no application path writes back to it.
--     - donor_key          Who is credited.
--     - amount             Optional partial attribution. NULL means the whole
--                          gift is attributed, which the UI states in words
--                          instead of silently substituting the gift amount.
--     - credit_reason      matching_gift | solicited | household | other. CHECKed.
--
-- Double counting, and where it is prevented
--   The database deliberately permits several PEOPLE to be soft credited for one
--   donation, because that is a real thing development teams record. The
--   guarantee that a household total counts a gift once therefore lives in the
--   derivation, not in a constraint: householdModel.ts unions member donation ids
--   into a Set, sums each id once, and adds a soft credit only when its donation
--   id is not already in that set. The unique index below is on
--   (donation_id, donor_key), so the same PERSON cannot be credited twice for the
--   same gift; that case is always an error rather than a modelling choice.
--
-- RLS
--   Default deny, RLS on, authenticated only, no anon path. All three tables use
--   the normalized policy set that pledges and pledge_installments already use:
--   _internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin(),
--   split per verb (select / insert / update / delete) rather than FOR ALL, so no
--   policy grants a verb it did not mean to. _internal.is_platform_admin() is the
--   authoritative one; public.is_platform_admin() is a divergent second function
--   and is deliberately not used. A service_role FOR ALL policy is included for
--   backfills and edge functions, matching the house pattern.
--
--   These tables carry donor identity (an email-derived and a name-derived key),
--   so they are scoped exactly as the donor PII tables are. anon holds legacy
--   full grants on the older donor tables; that mistake is not repeated here, and
--   REVOKE ALL FROM anon is written explicitly rather than assumed from defaults.
--
-- Triggers
--   set_<t>_updated_at uses public.update_updated_at_column(). tr_audit_* uses
--   public.fn_audit_log(), which reads nonprofit_id dynamically, so all three
--   tables are logged with no special casing.
--
-- Idempotency
--   create table / index use IF NOT EXISTS. Postgres has no IF NOT EXISTS for
--   CREATE POLICY or CREATE TRIGGER, so each one is preceded by DROP ... IF EXISTS.
--
-- Reversibility
--   Additive only. Three new tables, no ALTER of an existing table, no backfill,
--   no drop. Nothing outside these three relations changes.

-- ─── donor_households ────────────────────────────────────────────────────────

create table if not exists public.donor_households (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  name text not null,
  primary_donor_key text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_donor_households_nonprofit
  on public.donor_households (nonprofit_id);

alter table public.donor_households enable row level security;
revoke all on public.donor_households from anon;

drop policy if exists "donor_households_select_norm" on public.donor_households;
create policy "donor_households_select_norm" on public.donor_households for select to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_households_insert_norm" on public.donor_households;
create policy "donor_households_insert_norm" on public.donor_households for insert to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_households_update_norm" on public.donor_households;
create policy "donor_households_update_norm" on public.donor_households for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_households_delete_norm" on public.donor_households;
create policy "donor_households_delete_norm" on public.donor_households for delete to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_households_service_all" on public.donor_households;
create policy "donor_households_service_all" on public.donor_households for all to service_role
  using (true) with check (true);

drop trigger if exists set_donor_households_updated_at on public.donor_households;
create trigger set_donor_households_updated_at
  before update on public.donor_households
  for each row execute function public.update_updated_at_column();

drop trigger if exists tr_audit_donor_households on public.donor_households;
create trigger tr_audit_donor_households
  after insert or update or delete on public.donor_households
  for each row execute function public.fn_audit_log();

-- ─── donor_household_members ─────────────────────────────────────────────────

create table if not exists public.donor_household_members (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  household_id uuid not null references public.donor_households (id) on delete cascade,
  donor_key text not null,
  crm_contact_id uuid,
  member_role text not null default 'member'
    check (member_role in ('primary', 'spouse', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- One membership row per person per household. The same person listed twice in
-- one household is always a bug, never a modelling choice.
create unique index if not exists idx_donor_household_members_unique
  on public.donor_household_members (household_id, donor_key);

-- The directory groups by asking "which household is this donor in?" for every
-- visible donor at once, so the org-scoped donor_key lookup is the hot path.
create index if not exists idx_donor_household_members_lookup
  on public.donor_household_members (nonprofit_id, donor_key);

alter table public.donor_household_members enable row level security;
revoke all on public.donor_household_members from anon;

drop policy if exists "donor_household_members_select_norm" on public.donor_household_members;
create policy "donor_household_members_select_norm" on public.donor_household_members
  for select to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_household_members_insert_norm" on public.donor_household_members;
create policy "donor_household_members_insert_norm" on public.donor_household_members
  for insert to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_household_members_update_norm" on public.donor_household_members;
create policy "donor_household_members_update_norm" on public.donor_household_members
  for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_household_members_delete_norm" on public.donor_household_members;
create policy "donor_household_members_delete_norm" on public.donor_household_members
  for delete to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donor_household_members_service_all" on public.donor_household_members;
create policy "donor_household_members_service_all" on public.donor_household_members
  for all to service_role using (true) with check (true);

drop trigger if exists set_donor_household_members_updated_at on public.donor_household_members;
create trigger set_donor_household_members_updated_at
  before update on public.donor_household_members
  for each row execute function public.update_updated_at_column();

drop trigger if exists tr_audit_donor_household_members on public.donor_household_members;
create trigger tr_audit_donor_household_members
  after insert or update or delete on public.donor_household_members
  for each row execute function public.fn_audit_log();

-- ─── donation_soft_credits ───────────────────────────────────────────────────

create table if not exists public.donation_soft_credits (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  donation_id uuid not null references public.donations (id) on delete cascade,
  donor_key text not null,
  crm_contact_id uuid,
  amount numeric,
  credit_reason text not null default 'other'
    check (credit_reason in ('matching_gift', 'solicited', 'household', 'other')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- The reporting path: "which gifts is this donor credited for?", org-scoped.
create index if not exists idx_donation_soft_credits_donor
  on public.donation_soft_credits (nonprofit_id, donor_key);

-- The gift path: "who is credited for this gift?", used when a household total
-- needs to know whether a credited gift is already counted in its own giving.
create index if not exists idx_donation_soft_credits_donation
  on public.donation_soft_credits (donation_id);

-- Several PEOPLE may share credit for one gift; that is the point of the table.
-- The same person credited twice for the same gift is a duplicate, so it is refused.
create unique index if not exists idx_donation_soft_credits_unique
  on public.donation_soft_credits (donation_id, donor_key);

alter table public.donation_soft_credits enable row level security;
revoke all on public.donation_soft_credits from anon;

drop policy if exists "donation_soft_credits_select_norm" on public.donation_soft_credits;
create policy "donation_soft_credits_select_norm" on public.donation_soft_credits
  for select to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donation_soft_credits_insert_norm" on public.donation_soft_credits;
create policy "donation_soft_credits_insert_norm" on public.donation_soft_credits
  for insert to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donation_soft_credits_update_norm" on public.donation_soft_credits;
create policy "donation_soft_credits_update_norm" on public.donation_soft_credits
  for update to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin())
  with check (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donation_soft_credits_delete_norm" on public.donation_soft_credits;
create policy "donation_soft_credits_delete_norm" on public.donation_soft_credits
  for delete to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id) or _internal.is_platform_admin());

drop policy if exists "donation_soft_credits_service_all" on public.donation_soft_credits;
create policy "donation_soft_credits_service_all" on public.donation_soft_credits
  for all to service_role using (true) with check (true);

drop trigger if exists set_donation_soft_credits_updated_at on public.donation_soft_credits;
create trigger set_donation_soft_credits_updated_at
  before update on public.donation_soft_credits
  for each row execute function public.update_updated_at_column();

drop trigger if exists tr_audit_donation_soft_credits on public.donation_soft_credits;
create trigger tr_audit_donation_soft_credits
  after insert or update or delete on public.donation_soft_credits
  for each row execute function public.fn_audit_log();

-- end of migration: donor_households_and_soft_credits
