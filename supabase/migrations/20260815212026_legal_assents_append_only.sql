-- public.legal_assents: an append-only record of who accepted which version of
-- the Terms and the Privacy Policy, and when.
--
-- WHY THIS EXISTS
--
-- Signup showed the sentence "By continuing you agree to our Terms and Privacy
-- Policy" as 11px passive text at the foot of the form. There was no checkbox,
-- no affirmative act, and nothing recorded anywhere: a search for terms_accepted
-- across src/ returned zero hits on account creation. The one place the field
-- existed was the nonprofit-claim edge path, where it is read straight out of
-- client-supplied body.metaSignals and therefore proves nothing.
--
-- That matters because everything protecting the company sits inside that
-- contract: binding arbitration and the class-action waiver (Terms section 11),
-- the liability cap (section 9), and the indemnity (section 10). Enforcement of
-- an online agreement turns on proof of an affirmative act, and the Ninth
-- Circuit, which the Terms' own governing-law clause selects, declined to
-- enforce a sign-in wrap on those grounds in Chabolla v. ClassPass (Feb 2025).
-- Without a stored record there is nothing to produce even where assent did
-- happen.
--
-- SHAPE, AND WHY IT IS A TABLE RATHER THAN COLUMNS ON profiles
--
-- Assent is an event, not an attribute. A person accepts v2026-08-11 today and
-- v2027-01-04 after the next material change, and the defensible artifact is the
-- history rather than the latest value. Keeping it out of profiles also keeps it
-- away from the privilege-escalation surface that
-- 20260701011111_prevent_profile_privilege_escalation.sql exists to guard.
--
-- Append-only is enforced by the grant set, not by a trigger: authenticated
-- holds INSERT and SELECT and nothing else, so there is no verb with which to
-- revise or erase a record. Per the standing gotcha that every new table is born
-- granted to anon (INSERT, UPDATE, DELETE and TRUNCATE included), the revoke
-- below names both browser roles explicitly rather than trusting the default.

begin;

create table if not exists public.legal_assents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document text not null check (document in ('terms', 'privacy')),
  version text not null,
  -- The surface the person was standing on. Free text on purpose: it is
  -- evidence about context, never an input to an authorization decision.
  context text,
  -- The moment the person accepted. Kept distinct from created_at because they
  -- are the same instant today but would diverge under any future backfill, and
  -- the evidentiary value belongs to when acceptance happened, not to when the
  -- row was written.
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

comment on table public.legal_assents is
  'Append-only record of Terms and Privacy Policy acceptance. authenticated holds INSERT and SELECT only, so a row cannot be revised or deleted from the browser. One row per document per acceptance; the history is the artifact.';

create index if not exists legal_assents_user_id_idx
  on public.legal_assents (user_id, document, accepted_at desc);

alter table public.legal_assents enable row level security;

-- Born-granted defaults are wrong for this table. Take everything back from both
-- browser roles first, then grant exactly the two verbs append-only requires.
revoke all on public.legal_assents from anon;
revoke all on public.legal_assents from authenticated;

grant select, insert on public.legal_assents to authenticated;

-- A person may write and read their own acceptances. No UPDATE or DELETE policy
-- exists, and no UPDATE or DELETE grant exists either, so the absence of a
-- policy is not the only thing standing between a user and a rewritten record.
drop policy if exists legal_assents_insert_own on public.legal_assents;
create policy legal_assents_insert_own
  on public.legal_assents
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists legal_assents_select_own on public.legal_assents;
create policy legal_assents_select_own
  on public.legal_assents
  for select
  to authenticated
  using (user_id = (select auth.uid()));

commit;

-- Verify:
--   select has_table_privilege('anon','public.legal_assents','SELECT');           -- false
--   select has_table_privilege('authenticated','public.legal_assents','UPDATE');  -- false
--   select has_table_privilege('authenticated','public.legal_assents','DELETE');  -- false
--   select has_table_privilege('authenticated','public.legal_assents','INSERT');  -- true
