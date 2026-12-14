-- A sync must never overwrite a human's classification.
--
-- syncChartOfAccounts upserts on (nonprofit_id, source, external_id) with the
-- full row, so every column is replaced on conflict. Once Phil started writing a
-- proposal on every sync, each run would have reset a finance lead's confirmed
-- function_type back to a guess, silently, on a schedule. The correction would
-- appear to work and then quietly revert.
--
-- Guarding this in the adapter would only cover the adapter. A trigger covers
-- every writer, including a future CRM adapter and any manual repair script.

create or replace function public._preserve_confirmed_classification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A human's decision outranks any later proposal. Nothing else about the row
  -- is protected here: name, type and sub-type SHOULD track the provider.
  if old.classification_source = 'human_confirmed'
     and coalesce(new.classification_source, '') <> 'human_confirmed' then
    new.function_type := old.function_type;
    new.fund_type := old.fund_type;
    new.classification_source := old.classification_source;
    new.classification_rationale := old.classification_rationale;
    new.confirmed_by := old.confirmed_by;
    new.confirmed_at := old.confirmed_at;
  end if;

  return new;
end;
$$;

comment on function public._preserve_confirmed_classification() is
  'Keeps a human-confirmed functional/fund class through a provider re-sync. Without it every sync silently reverts the org corrections made in Revenue > Mappings.';

drop trigger if exists preserve_confirmed_classification on public.chart_of_accounts;
create trigger preserve_confirmed_classification
  before update on public.chart_of_accounts
  for each row
  execute function public._preserve_confirmed_classification();
