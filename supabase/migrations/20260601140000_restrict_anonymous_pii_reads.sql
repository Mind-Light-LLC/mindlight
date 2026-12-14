-- 20260601140000_restrict_anonymous_pii_reads.sql
-- SECURITY FIX (F3, F4, F5). Three tables exposed PII to anonymous callers via `USING (true)`
-- SELECT policies. Close each. Same logical change (remove anonymous PII reads) across the
-- three affected tables.

-- F3: ai_nonprofit_feedback exposed submitter name/email/feedback_text to anon.
drop policy if exists "Allow select for all" on public.ai_nonprofit_feedback;
create policy "Feedback readable by admins and owning org"
on public.ai_nonprofit_feedback
for select
to authenticated
using (public.is_admin() or public.can_access_nonprofit_id(nonprofit_id));
-- (The anon INSERT policy "Allow public insert to feedback" is intentionally preserved so the
--  public feedback form still works.)

-- F5: event_rsvps exposed the entire attendee/relationship graph to anon.
drop policy if exists "RSVPs are readable by everyone" on public.event_rsvps;
create policy "RSVPs readable by attendee and org"
on public.event_rsvps
for select
to authenticated
using (profile_id = auth.uid() or public.can_access_nonprofit_id(nonprofit_id));
-- (Existing own-RSVP management and INSERT policies are preserved.)

-- F4: nonprofit_board exposed every board member's email and phone to anon.
-- RLS is row-level, not column-level, so this draft restricts the table to org members.
-- DECISION PENDING: this hides the board from anonymous visitors entirely. If the public
-- profile shows board names/roles, do NOT ship this block as-is; instead add a safe public
-- view exposing only non-contact columns (name, role, bio, image_url) and keep this base-table
-- restriction. Ask before applying if public board display is required.
drop policy if exists "Board is readable by everyone." on public.nonprofit_board;
create policy "Board readable by org members"
on public.nonprofit_board
for select
to authenticated
using (public.can_access_nonprofit_id(nonprofit_id));
