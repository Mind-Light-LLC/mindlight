-- Revoke TRUNCATE from the browser roles on public.donations and
-- public.audit_logs.
--
-- WHY THIS VERB AND ONLY THIS VERB. RLS does not apply to TRUNCATE. For
-- SELECT, INSERT, UPDATE and DELETE a permissive grant is still filtered by
-- policy, so the policy is a real second control. For TRUNCATE there is no
-- second control: the grant IS the entire control, and a role holding it can
-- empty the table regardless of every policy on it.
--
-- Verified live 2026-08-13 before writing this file:
--   donations   anon, authenticated: DELETE, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--   audit_logs  anon, authenticated: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
-- Both sets are the born-grant residue: a new table in public is created
-- granting the full verb set to anon and authenticated, and only the verbs
-- someone later revoked are absent. 20260811181845 revoked INSERT on
-- donations and left the rest.
--
-- HONEST BOUND ON THE RISK, so nobody reads this as a patched breach:
-- PostgREST does not expose TRUNCATE, so the anon key alone was never a
-- one-request path to it. This closes the grant that would matter to anything
-- speaking SQL directly with a browser role, which is the correct posture for
-- donor records and the audit trail rather than a response to an incident.
--
-- WHAT THIS DELIBERATELY DOES NOT TOUCH. UPDATE stays granted, because
-- src/api/domains/financials.ts markDonationThanked updates donations from the
-- BROWSER today. Revoking UPDATE here would break the existing thank-you
-- stamp. The outbound-approval Edge function now stamps thanked_at
-- server-side, so that client path can retire in its own cell, with UPDATE and
-- DELETE revoked there once nothing in src/ depends on them. Doing it in this
-- migration would be a functional change wearing a hardening label.
--
-- Additive in the safe direction: this only removes privilege. No data is
-- touched, no policy changes, nothing is dropped.

revoke truncate on table public.donations from anon;
revoke truncate on table public.donations from authenticated;

revoke truncate on table public.audit_logs from anon;
revoke truncate on table public.audit_logs from authenticated;

comment on table public.donations is
  'Gift records. Client INSERT revoked 20260811181845 and TRUNCATE revoked 20260813140018: writes belong to Edge functions on the service client. UPDATE remains granted only because the browser thank-you stamp still uses it; retire that path before revoking UPDATE and DELETE.';
