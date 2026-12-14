-- 20260805161502_design_partner_preferred_term.sql
--
-- Allocated by: npm run migrations:new -- design_partner_preferred_term
--
-- Adds design_partner_applications.preferred_term. The pricing cards on
-- /design-partner became selectable, so an application now arrives already
-- carrying which term the applicant wants instead of it being buried in prose.
--
-- Written as a SEPARATE migration rather than folded into
-- 20260805143842_design_partner_applications, even though that table does not
-- exist on prod yet and editing it would have worked. The create migration is
-- already on the release trunk, which is exactly where "someone applied it while
-- you were editing" becomes possible, and a column added to an already-applied
-- file is skipped forever with no error. Additive and ordered is cheaper than
-- clever.
--
-- Additive only. No drop, no destructive alter, no backfill. Existing rows get
-- NULL, which is the correct reading: they never chose.
--
-- The INSERT policy is REPLACED rather than left alone, because a policy's
-- WITH CHECK does not implicitly cover a column added after it was written, and
-- an unguarded column on an anonymously writable table is how junk gets in.

alter table public.design_partner_applications
  add column if not exists preferred_term text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.design_partner_applications'::regclass
      and conname = 'design_partner_applications_preferred_term_check'
  ) then
    alter table public.design_partner_applications
      add constraint design_partner_applications_preferred_term_check
      check (preferred_term is null or preferred_term in ('six_month', 'twelve_month'));
  end if;
end
$$;

-- Re-state the anon INSERT policy so the new column is bounded by the same
-- WITH CHECK that guards every other applicant-supplied value.
drop policy if exists "Anyone can apply to be a design partner"
  on public.design_partner_applications;

create policy "Anyone can apply to be a design partner"
  on public.design_partner_applications
  for insert
  to anon, authenticated
  with check (
    full_name is not null
    and char_length(full_name) between 1 and 200
    and email is not null
    and char_length(email) between 3 and 320
    and organization_name is not null
    and char_length(organization_name) between 1 and 300
    and (title is null or char_length(title) <= 200)
    and (organization_website is null or char_length(organization_website) <= 500)
    and (primary_challenge is null or char_length(primary_challenge) <= 4000)
    and (desired_outcome is null or char_length(desired_outcome) <= 4000)
    and (decision_path is null or char_length(decision_path) <= 2000)
    and (notes is null or char_length(notes) <= 4000)
    and (source is null or char_length(source) <= 100)
    and (systems_of_record is null or array_length(systems_of_record, 1) <= 20)
    and (preferred_term is null or preferred_term in ('six_month', 'twelve_month'))
    -- An applicant may never open a row in a triaged state, or pre-deleted.
    and status = 'new'
    and deleted_at is null
  );

comment on column public.design_partner_applications.preferred_term is
  'Which term the applicant selected on the pricing cards. NULL means they never picked one.';
