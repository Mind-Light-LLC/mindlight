-- Program-scoped intake forms.
--
-- `nonprofit_forms` and `form_responses` shipped some time ago with a
-- `questions` jsonb column, `allow_anonymous`, `collect_email` and a
-- `confirmation_message`, and have never held a row. Nothing in src/ reads or
-- writes them; they appear only in the realtime table registry and the
-- account-erasure plan. So this is not a new engine, it is the missing link
-- between that engine and a program.
--
-- ADDITIVE and nullable. A form with a null `program_id` is an org-level form,
-- which is exactly what every existing (zero) row already is.
--
-- ON DELETE SET NULL, not CASCADE: deleting a program must not silently destroy
-- the responses people submitted to it. The form survives, unattached, and a
-- human decides. Destructive behaviour in a migration waits for a person
-- (.claude/rules/multi-agent-factory.md).

alter table public.nonprofit_forms
  add column if not exists program_id uuid
    references public.nonprofit_programs (id) on delete set null;

comment on column public.nonprofit_forms.program_id is
  'The program this form collects for. Null means an org-level form. Set null on program delete so submitted responses are never destroyed by removing a program.';

create index if not exists nonprofit_forms_program_id_idx
  on public.nonprofit_forms (program_id)
  where program_id is not null;
