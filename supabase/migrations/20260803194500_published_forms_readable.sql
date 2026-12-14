-- A published form must be readable by the person filling it in.
--
-- WHY THIS EXISTS, and it is not a nicety: the insert guard added minutes
-- earlier in 20260803193100 checks the form with
--
--   exists (select 1 from nonprofit_forms f where f.id = ... and f.is_active ...)
--
-- and that subquery runs AS THE INSERTING ROLE. `nonprofit_forms` had exactly
-- one policy, "Team members can manage forms", scoped to nonprofit_team. So for
-- `anon` the subquery saw zero rows, EXISTS was false, and EVERY submission was
-- rejected including legitimate ones.
--
-- Caught by probing the HAPPY PATH as anon, not just the three negatives. This
-- is the composition rule from `.claude/rules/security-truth.md` exactly: the
-- guard's safety argument depended on a second layer, and that layer did not
-- hold. A negatives-only probe would have reported success on a policy that
-- blocked the entire feature.
--
-- The grant is deliberately narrow: SELECT only, and only rows the org has
-- explicitly published for anonymous submission. A draft form, an inactive
-- form, or one that does not accept anonymous responses stays invisible. The
-- questions on a published form are public by definition, since anyone with the
-- link is meant to read them.
--
-- Verbs this policy covers: SELECT only. INSERT, UPDATE and DELETE on
-- nonprofit_forms remain governed by "Team members can manage forms", so anon
-- gains no ability to create or alter a form.

create policy "Anyone can read a published form"
  on public.nonprofit_forms
  for select
  using (is_active = true and allow_anonymous = true);

comment on policy "Anyone can read a published form" on public.nonprofit_forms is
  'Lets an anonymous respondent render a published form, and lets the form_responses insert guard resolve its EXISTS check. Scoped to is_active AND allow_anonymous so drafts stay private.';
