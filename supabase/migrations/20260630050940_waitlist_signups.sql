-- Waitlist signups: gauge pre-launch interest from the donor and funder front
-- doors on the homepage. Write-only from the public (anon) browser client:
-- anyone may INSERT their interest, nobody may read the list back from anon.
-- Reads are admin-only (and added later if/when we surface a waitlist console).

create table if not exists public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  persona text check (persona in ('donor', 'funder')),
  name text,
  note text,
  source text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_waitlist_signups_created_at
  on public.waitlist_signups (created_at desc);

create index if not exists idx_waitlist_signups_persona
  on public.waitlist_signups (persona);

alter table public.waitlist_signups enable row level security;

-- Insert: anyone (anon or authenticated) may join. Light shape guards keep the
-- row sane; the persona is constrained to the two front doors that route here.
create policy "Anyone can join the waitlist"
  on public.waitlist_signups
  for insert
  to anon, authenticated
  with check (
    email is not null
    and char_length(email) between 3 and 320
    and (persona is null or persona in ('donor', 'funder'))
    and (name is null or char_length(name) <= 200)
    and (note is null or char_length(note) <= 2000)
  );

-- Read: admins only. No anon/authenticated SELECT policy, so the browser client
-- cannot read the list back. Do NOT chain .select() onto the anon insert.
create policy "Admins can read the waitlist"
  on public.waitlist_signups
  for select
  to authenticated
  using (public.is_admin());

-- Table privileges. RLS still gates rows; these grant the bare verbs the
-- policies above rely on. Insert only for the public roles; select for admins
-- is mediated by the policy above (authenticated needs the table-level grant).
grant insert on public.waitlist_signups to anon, authenticated;
grant select on public.waitlist_signups to authenticated;
