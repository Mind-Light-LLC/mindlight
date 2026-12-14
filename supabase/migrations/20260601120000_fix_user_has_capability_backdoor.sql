-- 20260601120000_fix_user_has_capability_backdoor.sql
-- SECURITY FIX (F2). Remove the email-substring and hardcoded-email backdoor from
-- public.user_has_capability. The prior body returned god-mode (true for ANY capability on
-- ANY org) when the caller JWT email contained 'test' or 'example', or equalled a hardcoded
-- address. With open magic-link signup this is trivially mintable. This rewrite keeps ONLY the
-- legitimate platform-admin check and the org nonprofit_team capability/role check.
--
-- DECISION (2026-06-02): 'director' is REMOVED from the responsible-role bypass. Only
-- founder / executive_director / owner / admin retain org-wide capability bypass; a generic
-- director now receives only explicitly-granted capabilities (the required_cap = any(capabilities)
-- branch). EDs keep org-wide control; directors do not.
--
-- WARNING: automated test fixtures that rely on '@example.test' / '%test%' emails for capability
-- will lose access after this. Those tests must seed real nonprofit_team rows + capabilities.
--
-- This function is SECURITY DEFINER and backs 40+ RLS policies. Test with `supabase db reset`
-- locally before applying to prod. There is no staging project.

create or replace function public.user_has_capability(target_nonprofit_id text, required_cap text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
    cap_exists boolean;
begin
    -- Platform admins bypass capability checks.
    if exists (
        select 1 from public.profiles
        where id = auth.uid() and role = 'admin'
    ) then
        return true;
    end if;

    -- Org-scoped capability, or responsible-role bypass for the people legally/operationally
    -- responsible for the whole org.
    select exists (
        select 1
        from public.nonprofit_team
        where nonprofit_id = target_nonprofit_id
          and profile_id = auth.uid()
          and status = 'active'
          and (
            required_cap = any(capabilities)
            or role in ('founder', 'executive_director', 'owner', 'admin')
          )
    ) into cap_exists;

    return cap_exists;
end;
$function$;
