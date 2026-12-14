-- 20260602130000_scope_onboarding_leads_update_authenticated.sql
-- SECURITY FIX (DRAFT for human review; do NOT apply without sign-off).
--
-- Finding: policy "Leads can be updated within 24h while pending" on public.onboarding_leads
-- (baseline.sql:12040) is FOR UPDATE with NO role restriction (so anon-capable) and NO ownership
-- predicate. Any caller (including anonymous) who obtains a recent pending lead's id can overwrite
-- its email / first_name / last_name / claim_id / metadata, enabling onboarding hijack or
-- poisoning. Rated MEDIUM because the id is a random UUID (must leak to be exploitable).
--
-- Investigation: the ONLY code path that updates onboarding_leads is the admin tool
-- (src/api/domains/admin.ts -> `api.update('onboarding_leads', ...)`), which runs as an
-- authenticated admin. The anonymous onboarding flow CREATES leads (INSERT policy "Anyone can
-- create onboarding leads") but does NOT update them from an anonymous session. So restricting
-- UPDATE to authenticated callers does not break any current flow.
--
-- Fix: re-create the policy scoped to `authenticated` (same 24h / pending predicate otherwise).
--
-- VERIFY before applying: search the create-account / multi-step onboarding flow for any in-place
-- anonymous lead update. If a future flow needs anonymous in-place updates, do them SERVER-SIDE via
-- an Edge function (service-role) that validates the session/claim, rather than re-opening a broad
-- anonymous UPDATE policy. Optionally add a separate admin-scoped UPDATE policy if admins need to
-- edit leads outside the 24h/pending window.

drop policy if exists "Leads can be updated within 24h while pending" on public.onboarding_leads;

create policy "Leads can be updated within 24h while pending"
on public.onboarding_leads
for update
to authenticated
using ((status = 'pending') and (created_at > (now() - '24:00:00'::interval)))
with check (status = any (array['pending'::text, 'completed'::text]));
