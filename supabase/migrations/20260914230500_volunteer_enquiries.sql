-- 20260914230500_volunteer_enquiries.sql
--
-- Allocated by: npm run migrations:new -- volunteer_enquiries
--
-- The proposal object of the coordination loop (docs/product/COORDINATION_LOOP.md,
-- T382): step 3, the row a stranger leaves on /volunteer/:org when they ask to
-- help. Until now that page could only open a mail draft, because
-- volunteer_signups requires a profile_id and a stranger has no account; the
-- README of src/features/volunteer-public said so and 0 rows ever existed. This
-- table is the row that can exist, and the confirmation that answers it links
-- back through outbound_messages.enquiry_id. The ledger that records the loop
-- around it is the next migration (coordination_loop_ledger, T378).
--
-- ESCALATION SUMMARY FOR THE BATCH-LAND READ (red-tier: a stranger's name,
-- email and note). Ships maximally closed, the outbound_messages shape
-- (20260813002733):
--   * RLS on at birth; exactly ONE policy, FOR SELECT to authenticated, scoped
--     to ACTIVE nonprofit_team membership.
--   * Zero client write path. The postgres default ACL (read live 2026-09-14)
--     births a table granting anon SELECT, REFERENCES, TRIGGER, MAINTAIN and
--     authenticated the full verb set; REVOKE ALL strips both, then SELECT alone
--     is granted back to authenticated. anon ends with no grant and no policy.
--   * Writes arrive only through the volunteer-enquiry Edge door on the service
--     role: submit validates, rate-limits and inserts; confirm and decline stamp
--     decided_by from the caller's JWT. The CHECK constraints bind the door too:
--     a row cannot leave pending without a named human and a time.
--   * No new function. updated_at uses the live public.update_updated_at_column().
-- Additive only: one table, three indexes, one trigger, one policy, one nullable
-- column on outbound_messages. Nothing dropped, nothing rewritten; outbound_messages
-- held 0 rows on 2026-09-14.
--
-- FK targets verified live at preflight (.claude/plans/loop-enquiry-object/
-- schema-attestation.md): nonprofits.id text, volunteer_opportunities.id uuid,
-- profiles.id uuid, outbound_messages.id uuid.
--
-- No explicit BEGIN/COMMIT: a self-committing migration escapes the transaction
-- a dry run wraps it in.

create table if not exists public.volunteer_enquiries (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  opportunity_id uuid references public.volunteer_opportunities(id) on delete set null,
  -- What the stranger saw: title, status, created_at, updated_at of the posting
  -- at the moment they wrote. Survives deletion of the posting.
  opportunity_snapshot jsonb not null default '{}'::jsonb,
  name text not null,
  email text not null,
  note text,
  status text not null default 'pending' constraint volunteer_enquiries_status_check
    check (status in ('pending', 'confirming', 'confirmed', 'declined')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  constraint volunteer_enquiries_name_length check (char_length(name) between 1 and 120),
  constraint volunteer_enquiries_email_shape check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  constraint volunteer_enquiries_note_length check (note is null or char_length(note) <= 2000),
  constraint volunteer_enquiries_decision_stamped check (
    status = 'pending' or (decided_by is not null and decided_at is not null)
  )
);

comment on table public.volunteer_enquiries is
  'A stranger''s request to volunteer, left on the public /volunteer/:org page through the volunteer-enquiry Edge door. Step 3 of the coordination loop (docs/product/COORDINATION_LOOP.md). Browser roles hold no write grant and no write policy; the door validates, rate-limits and inserts on the service role, and a member''s decision (confirming, declined) is stamped server-side into decided_by. confirmed is written by the coordination recorder when the confirmation is sent.';
comment on column public.volunteer_enquiries.opportunity_snapshot is
  'The published subset the stranger observed: {title, status, created_at, updated_at} of the posting at submission. This is the freshness the public page showed, kept so the loop can say what was proposed against.';
comment on column public.volunteer_enquiries.email is
  'PII. Read only by active members of the organization (RLS); never placed in a receipt.';

create index if not exists idx_volunteer_enquiries_org_status
  on public.volunteer_enquiries (nonprofit_id, status)
  where deleted_at is null;
create index if not exists idx_volunteer_enquiries_org_created
  on public.volunteer_enquiries (nonprofit_id, created_at desc)
  where deleted_at is null;
-- One open proposal per person per posting; the door answers a repeat kindly.
create unique index if not exists uidx_volunteer_enquiries_open_per_email
  on public.volunteer_enquiries (opportunity_id, lower(email))
  where status = 'pending' and deleted_at is null;

drop trigger if exists volunteer_enquiries_touch_updated_at on public.volunteer_enquiries;
create trigger volunteer_enquiries_touch_updated_at
  before update on public.volunteer_enquiries
  for each row execute function public.update_updated_at_column();

alter table public.volunteer_enquiries enable row level security;
revoke all on table public.volunteer_enquiries from anon;
revoke all on table public.volunteer_enquiries from authenticated;
grant select on table public.volunteer_enquiries to authenticated;

drop policy if exists volunteer_enquiries_select_org on public.volunteer_enquiries;
create policy volunteer_enquiries_select_org
  on public.volunteer_enquiries
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.status = 'active'
    )
  );

-- The confirmation's link back to the proposal.
alter table public.outbound_messages
  add column if not exists enquiry_id uuid references public.volunteer_enquiries(id) on delete set null;

comment on column public.outbound_messages.enquiry_id is
  'The volunteer enquiry this confirmation answers (kind volunteer_confirmation). Set by the volunteer-enquiry door at staging; the outbound-approval door resolves the recipient from it; the coordination recorder follows it to the loop.';

create index if not exists idx_outbound_messages_enquiry
  on public.outbound_messages (enquiry_id)
  where enquiry_id is not null;
