-- Three-door onboarding: record the account-type door a user chose at create-account.
-- Additive and reversible. Does NOT touch the security-critical profiles.user_type
-- CHECK or the resolve_user_identity / handle_new_user hardening. The funder door
-- records intent only; it never grants a privileged user_type.

alter table public.profiles
  add column if not exists account_intent text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_account_intent_check'
  ) then
    alter table public.profiles
      add constraint profiles_account_intent_check
      check (account_intent is null or account_intent in ('donor', 'funder', 'nonprofit'));
  end if;
end$$;

comment on column public.profiles.account_intent is
  'Account-type door chosen at create-account (donor|funder|nonprofit). Declarative intent only, never a privileged role. Written via set_account_intent() for auth.uid().';

-- Narrow writer: a user may set ONLY their own account_intent, and only to an
-- allowed value. SECURITY DEFINER so it can write the row without widening any
-- table policy; it touches no other column and no other user.
create or replace function public.set_account_intent(p_intent text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if p_intent is null or p_intent not in ('donor', 'funder', 'nonprofit') then
    raise exception 'invalid account_intent: %', p_intent;
  end if;

  update public.profiles
     set account_intent = p_intent
   where id = auth.uid();
end;
$$;

revoke all on function public.set_account_intent(text) from public;
revoke all on function public.set_account_intent(text) from anon;
grant execute on function public.set_account_intent(text) to authenticated;
