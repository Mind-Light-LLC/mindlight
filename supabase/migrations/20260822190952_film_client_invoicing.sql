-- film_clients + film_invoices: accounts receivable for Mind Light Films.
--
-- Every Stripe path in this repo until now moved money TO a nonprofit
-- (donations, tickets, Connect transfers) or FROM an org to us (subscriptions).
-- This is the first one where the production company bills its own clients, so
-- the reachability argument is written for that flow rather than borrowed.
--
-- Security posture, stated before the DDL per .claude/rules/security-truth.md.
-- Introspected live 2026-08-22; the full attestation is at
-- .claude/plans/2026-08-22-film-invoicing/schema-attestation.md.
--
--   WHO MAY REACH film_invoices:
--     anon           nothing.
--     authenticated  SELECT their own rows only (owner_id = auth.uid()).
--                    NO INSERT, NO UPDATE, NO DELETE — not narrowed by policy,
--                    NEVER GRANTED. A client who could write here could mint a
--                    zero-dollar invoice or flip status to 'paid'. Withholding
--                    the verb means a future policy mistake cannot reopen it.
--     service_role   full. The edge function creates; the webhook updates.
--                    These are the only writers that exist.
--
--   film_clients carries the same shape for the same reason.
--
--   Not authority tables: no column here is consulted to grant capability.
--   owner_id scopes rows, it does not confer privilege. SEC-01/SEC-06 do not
--   tighten further.
--
-- Verified live before writing this file: TWO default ACLs on schema public
-- (owned by postgres AND by supabase_admin) grant arwdDxtm to anon AND
-- authenticated on every new table. The REVOKEs below are therefore the real
-- guard, and the policies are the per-row filter behind them.
--
-- Stripe is the book of record. These tables are a projection of it for the
-- client-facing surface. That is why owner_id CASCADEs on user delete the way
-- film_briefs does: erasing an account destroys a view, not a financial record,
-- and a RESTRICT here would instead block the account-erasure path.

-- ── film_clients ───────────────────────────────────────────────────────────
-- One row per film client, holding their films-side Stripe customer.
--
-- Deliberately NOT profiles.stripe_customer_id. That column exists and is text,
-- but it holds the DONOR-side customer for the giving rail. Sharing one Stripe
-- customer between donation activity and production invoices would tangle two
-- businesses' books, which matters more than usual while Mind Light is a
-- Delaware PBC and Stripe still carries the LLC.
create table public.film_clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- The films-side Stripe customer. Unique so a second invoice can never
  -- silently create a second customer for the same person.
  stripe_customer_id text not null unique,
  org_name text check (org_name is null or char_length(org_name) <= 200),
  -- Snapshot of the address the invoice was sent to, for the record. Stripe
  -- holds the authoritative copy on the customer object.
  billing_email text check (billing_email is null or char_length(billing_email) <= 320),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint film_clients_one_per_owner unique (owner_id)
);

comment on table public.film_clients is
  'Film production clients and their films-side Stripe customer. One row per user; RLS owner-read, service-role write.';

-- ── film_invoices ──────────────────────────────────────────────────────────
create table public.film_invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,

  -- Stripe identity. stripe_invoice_id is unique so the webhook is idempotent:
  -- a redelivered event updates the same row instead of inserting a second one.
  stripe_invoice_id text not null unique,
  stripe_customer_id text not null,
  hosted_invoice_url text,
  invoice_pdf_url text,

  -- What it is for. band_id denormalizes the PRICE_BANDS id so a human reading
  -- the table knows which service was sold without re-deriving it.
  kind text not null check (kind in ('deposit', 'balance', 'full')),
  band_id text check (band_id is null or char_length(band_id) <= 64),
  project_title text check (project_title is null or char_length(project_title) <= 200),
  description text check (description is null or char_length(description) <= 2000),

  -- Money in whole cents, exactly as Stripe holds it. Never a float, and never
  -- dollars: the value that reaches Stripe and the value stored here are the
  -- same integer, so they cannot drift by a rounding rule.
  amount_due_cents integer not null check (amount_due_cents >= 0),
  amount_paid_cents integer not null default 0 check (amount_paid_cents >= 0),
  currency text not null default 'usd' check (char_length(currency) = 3),

  -- Lifecycle, mirrored from Stripe rather than decided here. The check list is
  -- Stripe's own invoice.status enum; an unknown value means Stripe changed and
  -- we want the write to fail loudly rather than store a status nothing reads.
  status text not null check (status in ('draft', 'open', 'paid', 'void', 'uncollectible')),
  due_at timestamptz,
  finalized_at timestamptz,
  paid_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.film_invoices is
  'Mind Light Films accounts receivable, projected from Stripe. RLS owner-READ only; all writes are service-role.';

-- The client surface lists a single owner's invoices, newest first.
create index film_invoices_owner_created_idx
  on public.film_invoices (owner_id, created_at desc);

-- The webhook looks a row up by Stripe's id on every event; the unique
-- constraint already indexes it, so no second index is created here.

-- Reuses the live helper verified by pg_get_functiondef on 2026-08-22; this
-- migration creates no function of its own.
create trigger film_clients_set_updated_at
  before update on public.film_clients
  for each row execute function public.update_updated_at_column();

create trigger film_invoices_set_updated_at
  before update on public.film_invoices
  for each row execute function public.update_updated_at_column();

alter table public.film_clients enable row level security;
alter table public.film_invoices enable row level security;

-- Strip the born-open default ACLs (see header), then grant back the minimum.
revoke all on table public.film_clients from public;
revoke all on table public.film_clients from anon;
revoke all on table public.film_clients from authenticated;
revoke all on table public.film_invoices from public;
revoke all on table public.film_invoices from anon;
revoke all on table public.film_invoices from authenticated;

-- SELECT and nothing else. This single line is the load-bearing guard: with no
-- INSERT or UPDATE grant, no policy on these tables can let a client write one.
grant select on table public.film_clients to authenticated;
grant select on table public.film_invoices to authenticated;

-- Per-verb policies rather than FOR ALL (SEC-01 discipline), owner-scoped,
-- auth.uid() wrapped in a scalar subquery for the initplan optimization.
create policy film_clients_select_own
  on public.film_clients
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy film_invoices_select_own
  on public.film_invoices
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

comment on policy film_invoices_select_own on public.film_invoices is
  'Read-only, own rows. Writes are service-role only and the verbs are not granted to authenticated at all.';
