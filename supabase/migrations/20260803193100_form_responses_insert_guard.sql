-- APPLIED 2026-08-03 on Dishant's explicit "apply the policy" in conversation.
--
-- This file was staged as `.PENDING-HUMAN` because
-- `.claude/rules/security-truth.md` escalates any RLS policy on PII to a named
-- human, and form responses carry names, phone numbers, guardian contacts and,
-- for youth programs, data about minors. He gave the word; the negative probes
-- at the foot of this file were run as `anon` after applying, in a rolled-back
-- transaction, and all three rejections were observed rather than assumed.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT IS WRONG TODAY, verified against prod 2026-08-03
-- ─────────────────────────────────────────────────────────────────────────
--
--   policy "Anyone can submit form responses"  FOR INSERT
--   WITH CHECK (form_id IS NOT NULL)
--
-- That is the entire guard. It does not check that the form exists, that it is
-- active, that it accepts anonymous submissions, or that the `nonprofit_id` on
-- the row matches the form's own org. `anon` holds INSERT on the table, so
-- anyone with the public anon key can write arbitrary rows attributed to any
-- organisation, with any respondent email, against a random uuid.
--
-- It is inert only because nothing writes to this table yet. Shipping the
-- intake-form feature is exactly what makes it reachable, which is why the
-- feature cell stops at the staff-side read path and does not open a public
-- submission surface.
--
-- Not addressed here, because it is not specific to this table: `anon` also
-- holds TRUNCATE on 235 of 245 public tables. That is the Supabase default
-- grant (`profiles` is the one place it was deliberately revoked) and belongs
-- to the SEC-06 posture work, not to a forms cell.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE REPLACEMENT
-- ─────────────────────────────────────────────────────────────────────────
-- Every verb the guard must cover, stated: this is INSERT only. SELECT is
-- already restricted to team members and stays untouched. There is no UPDATE
-- or DELETE policy, so RLS denies both by default, which is correct for a
-- submission record and is left alone.

begin;

drop policy if exists "Anyone can submit form responses" on public.form_responses;

create policy "Submit to a published form that accepts submissions"
  on public.form_responses
  for insert
  with check (
    exists (
      select 1
      from public.nonprofit_forms f
      where f.id = form_responses.form_id
        and f.is_active = true
        and f.allow_anonymous = true
        -- The row cannot claim an org the form does not belong to.
        and f.nonprofit_id = form_responses.nonprofit_id
    )
  );

commit;

-- ─────────────────────────────────────────────────────────────────────────
-- VERIFY AFTER APPLYING (by object, never by ledger)
-- ─────────────────────────────────────────────────────────────────────────
--   select polname, pg_get_expr(polwithcheck, polrelid)
--     from pg_policy p join pg_class c on c.oid = p.polrelid
--    where c.relname = 'form_responses' and polcmd = 'a';
--
-- Then prove the negative as the anon role: an insert naming an inactive form,
-- a form with allow_anonymous false, or a mismatched nonprofit_id must all be
-- rejected. A policy nobody probed is a claim, not a control.
