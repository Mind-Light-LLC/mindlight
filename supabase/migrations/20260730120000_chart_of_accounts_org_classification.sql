-- Let an organisation CORRECT its own account classification.
--
-- chart_of_accounts shipped with a SELECT policy and no write policy, so the two
-- columns that drive every functional-expense and net-asset figure
-- (function_type, fund_type) could only ever be set by a service-role sync. An
-- org looking at a misclassified account had no way to fix it, and a
-- misclassification is not cosmetic: it moves dollars between program and
-- management on the 990.
--
-- Additive only. Existing SELECT policy and service-role writes are untouched.

-- Who Phil proposed, and whether a human agreed. Without this the view cannot
-- tell "Phil guessed program" from "the finance lead confirmed program", and the
-- whole point of the Mappings surface is that the difference is visible.
alter table public.chart_of_accounts
  add column if not exists classification_source text
    check (classification_source in ('provider', 'phil_proposed', 'human_confirmed')),
  add column if not exists classification_rationale text,
  add column if not exists confirmed_by uuid references auth.users (id),
  add column if not exists confirmed_at timestamptz;

comment on column public.chart_of_accounts.classification_source is
  'provider = came with the account; phil_proposed = inferred, NOT yet agreed; human_confirmed = a person accepted it. Unconfirmed rows belong in "Needs a decision".';

-- Org members with the finance capability may correct the classification.
drop policy if exists "chart_of_accounts_org_classify" on public.chart_of_accounts;
create policy "chart_of_accounts_org_classify"
  on public.chart_of_accounts
  for update
  to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'))
  with check (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'));

-- A policy cannot restrict WHICH columns are written, so a trigger does it.
-- The provider owns the account's identity; we own only how it is classified.
-- Without this, an UPDATE granted for classification could silently rewrite the
-- external id and fork the org's chart from the ledger it mirrors.
create or replace function public._guard_chart_of_accounts_provider_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- service_role performs the sync and legitimately rewrites provider columns.
  if current_setting('request.jwt.claim.role', true) = 'service_role' then
    return new;
  end if;

  if new.nonprofit_id is distinct from old.nonprofit_id
     or new.external_id is distinct from old.external_id
     or new.name is distinct from old.name
     or new.account_type is distinct from old.account_type then
    raise exception
      'chart_of_accounts: provider-owned columns are immutable; only function_type, fund_type and their provenance may be corrected';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_chart_of_accounts_provider_columns on public.chart_of_accounts;
create trigger guard_chart_of_accounts_provider_columns
  before update on public.chart_of_accounts
  for each row
  execute function public._guard_chart_of_accounts_provider_columns();
