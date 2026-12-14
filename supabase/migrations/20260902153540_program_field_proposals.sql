-- program_field_proposals: the confirmation step between a field message and the
-- record it would create.
--
-- Why this table exists. public.program_field_messages links a message straight to
-- the record it produced via result_kind / result_record_id, with nothing in
-- between. That is fine for the one shape it was built for (a strict-grammar
-- inventory movement, "OUT 12 boxes cereal") and wrong for everything else: a
-- field worker's free-text report is uncertain by nature, and writing uncertain
-- field data directly into the governed record is exactly what the governed-record
-- program says must not happen. This is the missing middle.
--
-- Shape mirrors public.outbound_messages deliberately, which is the durable
-- approval spine this repo already uses in the other direction: a status
-- lifecycle, a named human on the decision, provenance carried as jsonb, and NO
-- write grant for browser roles because every transition happens in one edge door
-- on the service client. Inbound proposals are the same problem pointing the other
-- way, so they get the same answer rather than a second invented one.
--
-- Additive only. RLS on, read scoped to org membership, writes ungranted.

begin;

create table if not exists public.program_field_proposals (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  -- Generated mirror of nonprofit_id, matching grant_milestones and the rest of
  -- the org-scoped tables, so tenant-keyed tooling reads one column name.
  tenant_id text not null generated always as (nonprofit_id) stored,

  -- Where it came from. All three are SET NULL rather than CASCADE: a proposal
  -- that has been accepted is part of the record's history, and retiring the
  -- channel a worker used must not erase the evidence for a shipped outcome.
  program_id uuid references public.nonprofit_programs(id) on delete set null,
  channel_id uuid references public.program_field_channels(id) on delete set null,
  message_id uuid references public.program_field_messages(id) on delete set null,

  -- What kind of record this would become when accepted. Constrained rather than
  -- free text so an unhandled kind fails at the write instead of sitting in a
  -- queue nothing knows how to accept.
  kind text not null check (kind in ('outcome_report')),

  -- The staged change, in the shape the accept path will write. Never applied
  -- until a person accepts.
  proposed jsonb not null default '{}'::jsonb,

  -- What the worker actually sent: the message body, any media, and how the
  -- proposal was derived from it. This is what a reviewer reads to decide, and
  -- what a funder report cites later.
  evidence jsonb not null default '{}'::jsonb,

  -- Visible uncertainty, carried rather than hidden. 'unreviewed' is the honest
  -- default: nothing has assessed this yet.
  confidence text not null default 'unreviewed'
    check (confidence in ('unreviewed', 'low', 'medium', 'high')),

  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'superseded')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,

  -- What it became on accept. Same pair program_field_messages uses, kept here so
  -- an accepted proposal points at its outcome row.
  result_kind text,
  result_record_id uuid,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,

  -- A decided proposal must say who decided it and when. Enforced here because
  -- "a named human on the decision" is the whole point of the table, and an
  -- application-only guard is the thing security-truth.md says proves nothing.
  constraint program_field_proposals_decision_complete check (
    (status in ('pending', 'superseded'))
    or (decided_by is not null and decided_at is not null)
  )
);

comment on table public.program_field_proposals is
  'Confirmation step between an inbound field message and the governed record it would create. Writes happen only in the review edge door on the service client; browser roles hold SELECT only.';

-- The review queue read: pending proposals for an org, newest first.
create index if not exists idx_program_field_proposals_org_status
  on public.program_field_proposals (nonprofit_id, status, created_at desc)
  where deleted_at is null;

-- The program timeline read.
create index if not exists idx_program_field_proposals_program
  on public.program_field_proposals (program_id, created_at desc)
  where deleted_at is null;

-- Tracing a proposal back to the message that produced it.
create index if not exists idx_program_field_proposals_message
  on public.program_field_proposals (message_id);

-- ───────────────────────────────────────────────────────────────────────────
-- Grants and RLS
--
-- Every new relation in this database is born granted to anon and authenticated
-- (the default ACL), so a migration that only adds policies leaves the table open
-- at the grant layer. The revoke below is the load-bearing line, not decoration.
-- authenticated then gets SELECT back and nothing else: proposals are created and
-- decided in the review edge door on the service client, exactly as
-- outbound_messages is, so no browser role needs a write grant.
-- ───────────────────────────────────────────────────────────────────────────

revoke all on public.program_field_proposals from anon;
revoke all on public.program_field_proposals from authenticated;
grant select on public.program_field_proposals to authenticated;

alter table public.program_field_proposals enable row level security;

-- Read: active members of the owning org, plus the platform admin override.
-- Matches the predicate already proven on grant_allocations and the rest of the
-- org-scoped tables; is_member_of_tenant resolves through current_tenant_ids(),
-- which keys on auth.uid() and therefore returns nothing for an anonymous session.
drop policy if exists program_field_proposals_org_read on public.program_field_proposals;
create policy program_field_proposals_org_read
  on public.program_field_proposals
  for select
  to authenticated
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    or _internal.is_platform_admin()
  );

-- Service role owns every write. Named explicitly rather than relying on the
-- service key bypassing RLS, so the intent survives a future RLS-forced setting.
drop policy if exists program_field_proposals_service_all on public.program_field_proposals;
create policy program_field_proposals_service_all
  on public.program_field_proposals
  for all
  to service_role
  using (true)
  with check (true);

commit;
