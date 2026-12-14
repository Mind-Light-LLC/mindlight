-- Outbound email audit log.
--
-- Until this table existed, nothing in Postgres could answer "was this email
-- actually sent?". The only trace of a send was one console.log in the
-- send-email Edge function, and the Supabase log API returns roughly 100 rows,
-- about a 45 minute window. An incident older than an hour was unreconstructable.
-- That is not hypothetical: an executive director's team invites vanished, and
-- by the time anyone looked the Edge and auth logs for the window were gone.
--
-- One row per recipient per terminal outcome. A batched transactional send to
-- five people writes five rows sharing one provider_message_id, because the
-- question is always about one person's address.
--
-- PII. This table holds recipient email addresses across every organization on
-- the platform. Read is platform-admin only. Writes are service-role only, via
-- the send-email function; service role bypasses RLS, so no write policy exists
-- and no authenticated caller can forge, alter, or erase a row.

create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),

  -- The address as the relay resolved it, one row per recipient.
  recipient text not null,

  -- Named React Email template, or null for the raw subject/html path.
  template text,

  -- Mirrors supabase/functions/_shared/consent/consentTypes.ts MessageClass.
  message_class text not null,

  -- The organization this was sent on behalf of. Null for platform mail: the
  -- contact form, auth mail, admin alerts. ON DELETE SET NULL, deliberately not
  -- CASCADE like webhook_outbox and communication_suppression: an audit row must
  -- survive the deletion of the organization it refers to, because that is
  -- precisely when someone needs to read it.
  nonprofit_id text references public.nonprofits(id) on delete set null,

  -- How the caller authenticated. 'anon' is the unauthenticated caller that was
  -- refused; 'anon-allowlisted' is the public contact form, which is permitted
  -- to reach a fixed internal inbox. Keeping them distinct matters: recording a
  -- refused caller as allowlisted would put a false statement in the one record
  -- built to be trusted during an incident.
  caller_kind text not null,

  -- Resend's id for the accepted message. Null when nothing reached the
  -- provider: a held recipient, a refusal, an error before the send call.
  provider_message_id text,

  -- 'sent'    the provider accepted it. Not proof of delivery.
  -- 'held'    the consent guard blocked this recipient, lawfully and on purpose.
  -- 'refused' the relay rejected the request, e.g. an unauthenticated 401.
  -- 'error'   the send path threw.
  outcome text not null,

  -- Why, for every outcome that is not a plain 'sent'. Carries the consent
  -- guard's decision code and sentence, or the error message.
  reason text,

  constraint email_sends_message_class_check
    check (message_class in ('transactional', 'commercial')),
  constraint email_sends_caller_kind_check
    check (caller_kind in ('service-role', 'user', 'anon-allowlisted', 'anon')),
  constraint email_sends_outcome_check
    check (outcome in ('sent', 'held', 'refused', 'error'))
);

comment on table public.email_sends is
  'Append-only audit log of outbound email, one row per recipient per terminal outcome. Answers "was this email actually sent?" beyond the ~45 minute Edge log window. Contains recipient addresses: PII, platform-admin read only.';
comment on column public.email_sends.provider_message_id is
  'Resend message id. Presence means the provider ACCEPTED the message, not that it was delivered. Delivery and bounce require the Resend webhook, which is not yet ingested.';
comment on column public.email_sends.outcome is
  'sent | held | refused | error. Absence of a row is not proof of non-send: the write is best-effort and never blocks mail.';

-- "Was this address emailed, and when?" is the forensic question. Everything
-- else is a scan of the recent tail.
create index if not exists email_sends_recipient_created_idx
  on public.email_sends (lower(recipient), created_at desc);
create index if not exists email_sends_created_idx
  on public.email_sends (created_at desc);
create index if not exists email_sends_nonprofit_created_idx
  on public.email_sends (nonprofit_id, created_at desc)
  where nonprofit_id is not null;

alter table public.email_sends enable row level security;

-- Default deny. Exactly one policy, and it is read-only.
--
-- _internal.is_platform_admin() resolves profiles.role in
-- (platform_admin, admin, superadmin). The live vocabulary also contains
-- 'nonprofit_admin', which does NOT match, and that is load-bearing: a
-- nonprofit's own admin must not read another organization's recipients.
--
-- The _internal schema grants USAGE to postgres only, which is fine here:
-- RLS policy expressions execute with the table owner's privileges, not the
-- caller's. Verified empirically on prod against public.pledges, which uses the
-- same predicate.
drop policy if exists email_sends_platform_admin_read on public.email_sends;
create policy email_sends_platform_admin_read
  on public.email_sends
  for select
  to authenticated
  using (_internal.is_platform_admin());
