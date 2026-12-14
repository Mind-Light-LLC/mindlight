-- nonprofit_network_members: the parent/child edge for a multi-chapter organisation.
--
-- Allocated by: npm run migrations:new -- nonprofit_network_members
--
-- WHY A NEW TABLE RATHER THAN A COLUMN ON nonprofits. A chapter is an ordinary
-- organisation in every respect the product already models: it has a workspace,
-- a team, programs, events, and its own books. What it additionally has is a
-- relationship to a parent, and that relationship carries facts of its own
-- (which kind of member, since when, whether it files its own taxes). Those are
-- properties of the EDGE, not of either organisation, so they live on the edge.
--
-- The alternative considered and rejected: scoping chapters INSIDE one org row
-- with a chapter_id on every table. That is a rebuild of the tenancy layer.
-- Measured 2026-08-25: 221 nonprofit_id columns across 276 tables, and 541 of
-- 752 RLS policies already scope by it. A chapter that is its own nonprofits row
-- inherits all of that isolation for free; the sub-scope approach would rewrite
-- every one of those policies, each rewrite a chance to open a hole.
--
-- THE MIXED-NETWORK FACT THIS TABLE EXISTS TO CARRY. HDSA's own site lists 54
-- chapters and affiliates. The IRS Business Master File holds 26 of them with
-- their OWN EINs (Bensalem PA 23-7131085, Bloomington MN 41-1794522, Cincinnati
-- OH 22-2942577, and so on). The remaining ~28 have no EIN because they file
-- under national. So the network is genuinely mixed: some members are separate
-- charities, some are not, and no single flag on the parent can express that.
-- `tax_relationship` is the column a receipt, a deductibility claim and a Form
-- 990 have to read, and getting it wrong misstates a donor's deduction.
--
-- IDS ARE text, DELIBERATELY. public.nonprofits.id is `text` with no default
-- (introspected 2026-08-25: data_type = text, is_nullable = NO, PRIMARY KEY
-- (id)). Most ids are uuid-SHAPED strings but at least two are human slugs, so a
-- uuid column here would accept 628 organisations and fail on the other two,
-- passing every demo and breaking on the real one. Both columns carry a real FK
-- so a uuid mistake dies at apply time (42804) rather than in production.
--
-- Additive. Creates one table. Changes no existing table, policy, or function.

create table if not exists public.nonprofit_network_members (
  id uuid primary key default gen_random_uuid(),

  parent_nonprofit_id text not null references public.nonprofits (id) on delete cascade,
  child_nonprofit_id  text not null references public.nonprofits (id) on delete cascade,

  -- What kind of member this is, in the network's own vocabulary. HDSA says
  -- "chapter" and "affiliate" and means different things by them; other networks
  -- say "branch" or run clinical "center" sites that are neither.
  member_role text not null default 'chapter',

  -- Whether this member files its own taxes, which is the fact the money surfaces
  -- read. Kept separate from member_role on purpose: HDSA has affiliates that are
  -- independent filers and chapters that are not, so the two do not imply
  -- each other and collapsing them would make receipts wrong.
  tax_relationship text not null default 'covered_by_parent',

  status text not null default 'active',

  -- What the parent may see of this member, and what the member inherits.
  -- Read as a whole rather than per-key so a missing key is never a grant.
  sharing_policy jsonb not null default '{}'::jsonb,

  -- Data-contract columns (docs/engineering/DATA_CONTRACT.md).
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,

  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint nonprofit_network_members_role_check check (
    member_role = any (array['chapter', 'affiliate', 'branch', 'center', 'region'])
  ),
  constraint nonprofit_network_members_tax_check check (
    tax_relationship = any (array['independent_filer', 'covered_by_parent'])
  ),
  constraint nonprofit_network_members_status_check check (
    status = any (array['active', 'inactive', 'archived'])
  ),
  -- An organisation cannot be its own chapter. Without this a self-edge would
  -- make the map's member-suppression hide the hub pin it is anchored to.
  constraint nonprofit_network_members_no_self check (
    parent_nonprofit_id <> child_nonprofit_id
  )
);

-- One live edge per pair. Partial on deleted_at so a retired edge does not block
-- re-adding a member that left and came back.
create unique index if not exists nonprofit_network_members_pair_uniq
  on public.nonprofit_network_members (parent_nonprofit_id, child_nonprofit_id)
  where deleted_at is null;

-- A member belongs to ONE network. Enforced rather than assumed, because the map
-- suppresses a member pin under its hub and two hubs would make that ambiguous:
-- the pin would be hidden under one network and missing from the other.
create unique index if not exists nonprofit_network_members_single_parent_uniq
  on public.nonprofit_network_members (child_nonprofit_id)
  where deleted_at is null and status = 'active';

create index if not exists idx_nonprofit_network_members_parent
  on public.nonprofit_network_members (parent_nonprofit_id)
  where deleted_at is null;

comment on table public.nonprofit_network_members is
  'Parent/child edges for multi-chapter organisations. Each member is an ordinary nonprofits row; this table carries only what belongs to the relationship. A member has at most one active parent.';
comment on column public.nonprofit_network_members.tax_relationship is
  'independent_filer = the member has its own EIN and files its own 990. covered_by_parent = it files under the parent. Receipts, deductibility claims and 990 surfaces read THIS, never member_role.';
comment on column public.nonprofit_network_members.sharing_policy is
  'What the parent may see and what the member inherits. Absent key means not shared: read the object as a whole, never key-by-key, so a missing key can never read as a grant.';

-- ── RLS ──────────────────────────────────────────────────────────────────────
-- On from creation, per .claude/rules/supabase.md. Read is public because the
-- edge is public information: a chapter's own profile already says which network
-- it belongs to, and the donor-facing map needs the edge to draw the network
-- layer for anonymous visitors. Nothing sensitive lives on this row; the
-- SHARING it authorises is enforced by the policies on the shared tables
-- themselves, not here.
--
-- Writes are service_role only. Creating an edge asserts that one organisation
-- is part of another, which is a claim about a legal and governance
-- relationship. That is an onboarding decision made server-side after evidence,
-- never something a browser session may assert about two orgs it does not own.

alter table public.nonprofit_network_members enable row level security;

drop policy if exists nonprofit_network_members_public_read on public.nonprofit_network_members;
create policy nonprofit_network_members_public_read
  on public.nonprofit_network_members
  for select
  to anon, authenticated
  using (deleted_at is null and status = 'active');

-- No INSERT, UPDATE or DELETE policy exists for anon or authenticated, so those
-- verbs are denied by RLS default-deny. service_role bypasses RLS entirely.
-- Stated explicitly because SEC-01 is about a FOR ALL policy on an authority
-- table: this grants SELECT only, to a predicate that hides nothing an
-- unauthenticated visitor could not already read off a public profile.
--
-- TRUNCATE, TRIGGER and REFERENCES are revoked here too, and that is not
-- belt-and-braces. `pg_default_acl` in this project grants ALL on every new
-- relation to anon and authenticated, so a table is born open and a revoke that
-- names only the verbs you were thinking about leaves the rest granted. Measured
-- on prod 2026-08-26, minutes after this migration was applied by hand during a
-- land: anon and authenticated held REFERENCES, SELECT, TRIGGER, TRUNCATE. The
-- revoke above had run and was green.
--
-- TRUNCATE is the one that matters. It is not a policy-checked verb: it empties
-- the table regardless of RLS, so the `for select ... using (...)` policy above
-- is no defence against it at all. RLS default-deny protects INSERT/UPDATE/
-- DELETE and does nothing here.
--
-- Fixed in prod by hand at apply time and captured here so every other
-- environment (sandbox, staging, a restore) gets the same end state. See
-- .claude/rules/security-truth.md SEC-06, and the born-open note in
-- .claude/rules/supabase.md.
revoke insert, update, delete, truncate, trigger, references
  on public.nonprofit_network_members from anon, authenticated;

-- ── updated_at ───────────────────────────────────────────────────────────────
-- public.update_updated_at_column is this repo's convention, carrying 81
-- triggers as of 2026-08-25. The name was introspected rather than assumed: the
-- first draft of this migration guarded on `set_updated_at`, which does not
-- exist here, so the guard would have been permanently false and the column
-- would have silently never updated. A guard that can never fire is worse than
-- no guard, because it reads as protection.
--
-- Still guarded, so the migration is safe against a database where the helper
-- has not been created yet, but now guarded on the name that is really there.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'update_updated_at_column'
  ) then
    drop trigger if exists trg_nonprofit_network_members_updated_at
      on public.nonprofit_network_members;
    create trigger trg_nonprofit_network_members_updated_at
      before update on public.nonprofit_network_members
      for each row execute function public.update_updated_at_column();
  end if;
end $$;
