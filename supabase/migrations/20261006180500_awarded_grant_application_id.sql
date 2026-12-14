-- Keep one canonical award record per grant application.
-- Existing grants remain unlinked. Do not infer an application from matching text.

alter table public.nonprofit_grants
  add column if not exists grant_application_id uuid;

create unique index if not exists nonprofit_grant_applications_id_nonprofit_key
  on public.nonprofit_grant_applications (id, nonprofit_id);

create unique index if not exists nonprofit_grants_application_once_key
  on public.nonprofit_grants (nonprofit_id, grant_application_id)
  where grant_application_id is not null;

alter table public.nonprofit_grants
  add constraint nonprofit_grants_application_org_required
  check (grant_application_id is null or nonprofit_id is not null);

alter table public.nonprofit_grants
  add constraint nonprofit_grants_application_org_fkey
  foreign key (grant_application_id, nonprofit_id)
  references public.nonprofit_grant_applications (id, nonprofit_id)
  on delete restrict;

comment on column public.nonprofit_grants.grant_application_id is
  'Awarded application promoted to this grant. Nullable for grants recorded outside the application workflow.';
