-- 20261012121554_phil_notifications.sql
--
-- Allocated by: npm run migrations:new -- phil_notifications (live ledger consulted,
-- 63 migration dirs and 299 live versions scanned; the stamp was allocated with
-- --dry-run so the cell could claim this exact path before the file existed).
--
-- WHY. Phil always-on program, decided by Dishant on 2026-10-12: when Phil finishes
-- background work (widget task runs) it may tell people through the in-app inbox, a
-- text message (sms-gateway) and email (send-email). Phil decides when something is
-- worth sending, under a per-person daily cap and quiet hours in the person's OWN
-- timezone. Today there is no per-user notification preference table, SMS alert
-- prefs live in nonprofit_team.alert_preferences with quiet hours evaluated in UTC
-- (defect CHN-4), no timezone is stored anywhere, and an owner seated only through
-- nonprofit_admins has no nonprofit_team row to hang prefs on. This is the data
-- layer only. Delivery (deciding, capping, sending, writing delivery outcomes) is a
-- separate cell and runs as the service role.
--
-- WHAT THIS ADDS (additive only, nothing existing is altered):
--   public.phil_notify_prefs       one row per (organization, person): channels,
--                                  quiet window in local minutes, IANA timezone,
--                                  daily cap. A missing row means the defaults.
--   public.phil_notifications      the inbox: one row per (organization, recipient,
--                                  dedupe_key), plus the per-channel delivery outcome
--                                  the server writes.
--   _internal.phil_is_iana_timezone(text)          the timezone CHECK helper
--   _internal.phil_notify_prefs_keys_immutable()   trigger: a prefs row never moves
--
-- QUIET HOURS. quiet_start_minute and quiet_end_minute are minutes after LOCAL
-- midnight in phil_notify_prefs.timezone (0..1439). start > end wraps midnight (the
-- default 22:00 to 08:00 is 1320 to 480). start = end means no quiet window. The
-- delivery cell evaluates the window as (now() at time zone timezone).
--
-- TIMEZONE VALIDATION, and why a CHECK and not a trigger over pg_timezone_names.
-- pg_timezone_names is a view that reads the whole tz database from disk on every
-- scan, and it would also need a schema-qualified read under search_path ''. The
-- CHECK calls _internal.phil_is_iana_timezone, which (1) requires an IANA shape,
-- Area/Location (up to three segments) or UTC, so POSIX strings like 'EST5EDT' and
-- abbreviations like 'PST' are refused even though Postgres would accept them, and
-- (2) asks pg_catalog.timezone(text, timestamptz) to resolve the name, which raises
-- 22023 for an unknown zone. Both calls are fully qualified, so it works under
-- search_path ''. It is STABLE, not IMMUTABLE, because a tzdata upgrade can retire a
-- name; a CHECK is evaluated only on write, so an existing row is never re-judged.
-- A CHECK function runs with the WRITER's EXECUTE privilege, so authenticated and
-- service_role are granted EXECUTE; it reads nothing and is not SECURITY DEFINER.
--
-- MEMBERSHIP. The same inlined predicate as 20261006170505_org_feature_flags (read
-- live on prod 2026-10-12): an ACTIVE nonprofit_team row, an ACTIVE nonprofit_admins
-- row, or nonprofits.owner_id. Chosen over _internal.is_member_of_tenant, which is
-- live and used by 95 policies, because that helper also admits status NULL and
-- 'approved' rows; this table holds a person's phone and email reach, so it takes
-- the strict form. The subqueries run as the caller and read the caller's OWN rows,
-- which nonprofit_team_select_authenticated (own row while active), "Users can view
-- own admin records" (own row) and nonprofits_select_authenticated_norm (true) all
-- admit on prod today. An owner seated only through nonprofit_admins, with no team
-- row, is covered by the second branch.
--
-- WHO MAY REACH WHAT (proved in .claude/plans/2026-10-12-phil-notifications-data/
-- security-note.md, behaviour in supabase/tests/philNotifications.test.sql):
--   anon           nothing. Every privilege revoked; no policy names anon.
--   authenticated  phil_notifications: SELECT own rows (user_id = auth.uid()) of an
--                  org where they still hold a seat; UPDATE of read_at only (column
--                  grant), same predicate. No INSERT, no DELETE, no other column.
--                  phil_notify_prefs: SELECT, INSERT and UPDATE of their own row for
--                  an org where they hold a seat. No DELETE. Keys cannot move.
--   service_role   SELECT, INSERT, UPDATE, DELETE on both (bypasses RLS). This is the
--                  only writer of phil_notifications and of delivery.
--
-- CONSENT. sms_enabled and email_enabled are the person's channel choice inside
-- Mind Light. They do NOT replace communication_consent or communication_suppression;
-- the delivery cell must still check both before any send.
--
-- BORN-OPEN DEFAULTS. On prod pg_default_acl grants every new public table to anon
-- and authenticated and every new function to PUBLIC. This file revokes everything
-- and grants back exactly what is listed above, and the final DO block fails the
-- migration if any of that did not hold.
--
-- DEPLOY. Do not apply from a cell. The founder applies it, verifies by object, then
-- npm run types:supabase.
--
-- ROLLBACK (only before any reader ships; it drops data):
--   drop table if exists public.phil_notifications;
--   drop table if exists public.phil_notify_prefs;
--   drop function if exists _internal.phil_notify_prefs_keys_immutable();
--   drop function if exists _internal.phil_is_iana_timezone(text);
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.

-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

create or replace function _internal.phil_is_iana_timezone(p_name text)
returns boolean
language plpgsql
stable
set search_path to ''
as $function$
begin
  if p_name is null
     or char_length(p_name) > 64
     or p_name !~ '^(UTC|[A-Z][A-Za-z_]*(/[A-Za-z0-9_+-]+){1,2})$' then
    return false;
  end if;
  perform pg_catalog.timezone(p_name, '2000-01-01 00:00:00+00'::timestamptz);
  return true;
exception
  when invalid_parameter_value then
    return false;
end;
$function$;

comment on function _internal.phil_is_iana_timezone(text) is
  'True when the name is an IANA zone (Area/Location or UTC) this server resolves. '
  'CHECK helper for phil_notify_prefs.timezone. Reads nothing. 2026-10-12.';

revoke all on function _internal.phil_is_iana_timezone(text) from public;
revoke all on function _internal.phil_is_iana_timezone(text) from anon;
grant execute on function _internal.phil_is_iana_timezone(text) to authenticated;
grant execute on function _internal.phil_is_iana_timezone(text) to service_role;

create or replace function _internal.phil_notify_prefs_keys_immutable()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.nonprofit_id is distinct from old.nonprofit_id
     or new.user_id is distinct from old.user_id then
    raise exception 'phil_notify_prefs: nonprofit_id and user_id cannot change'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

comment on function _internal.phil_notify_prefs_keys_immutable() is
  'BEFORE UPDATE trigger on phil_notify_prefs: a prefs row never moves to another '
  'organization or person. The keys are update-granted only so an upsert can name '
  'them unchanged. 2026-10-12.';

revoke all on function _internal.phil_notify_prefs_keys_immutable() from public;
revoke all on function _internal.phil_notify_prefs_keys_immutable() from anon;
revoke all on function _internal.phil_notify_prefs_keys_immutable() from authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.phil_notify_prefs
-- ---------------------------------------------------------------------------

create table if not exists public.phil_notify_prefs (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inbox_enabled boolean not null default true,
  sms_enabled boolean not null default false,
  email_enabled boolean not null default false,
  quiet_start_minute smallint not null default 1320
    constraint phil_notify_prefs_quiet_start_range check (quiet_start_minute between 0 and 1439),
  quiet_end_minute smallint not null default 480
    constraint phil_notify_prefs_quiet_end_range check (quiet_end_minute between 0 and 1439),
  timezone text not null default 'America/Los_Angeles'
    constraint phil_notify_prefs_timezone_iana check (_internal.phil_is_iana_timezone(timezone)),
  daily_cap smallint not null default 3
    constraint phil_notify_prefs_daily_cap_range check (daily_cap between 0 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_notify_prefs_org_user_key unique (nonprofit_id, user_id)
);

comment on table public.phil_notify_prefs is
  'Per person, per organization: which channels Phil may use, the quiet window in '
  'local minutes (start > end wraps midnight, start = end means none), the IANA '
  'timezone it is read in, and the daily cap. Missing row = defaults. Channel choice '
  'does not replace communication_consent or communication_suppression. 2026-10-12.';
comment on column public.phil_notify_prefs.quiet_start_minute is
  'Minutes after local midnight (timezone column) when quiet hours begin. Default 22:00.';
comment on column public.phil_notify_prefs.quiet_end_minute is
  'Minutes after local midnight (timezone column) when quiet hours end. Default 08:00.';
comment on column public.phil_notify_prefs.daily_cap is
  'Most SMS plus email sends Phil may make to this person for this org per local day.';
comment on column public.phil_notify_prefs.deleted_at is
  'Service role only. The browser holds no grant on it; readers treat a deleted row as defaults.';

create index if not exists phil_notify_prefs_user
  on public.phil_notify_prefs (user_id);

alter table public.phil_notify_prefs enable row level security;

drop trigger if exists phil_notify_prefs_keys_immutable on public.phil_notify_prefs;
create trigger phil_notify_prefs_keys_immutable
  before update on public.phil_notify_prefs
  for each row execute function _internal.phil_notify_prefs_keys_immutable();

drop trigger if exists phil_notify_prefs_updated_at on public.phil_notify_prefs;
create trigger phil_notify_prefs_updated_at
  before update on public.phil_notify_prefs
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_notify_prefs from public;
revoke all on table public.phil_notify_prefs from anon;
revoke all on table public.phil_notify_prefs from authenticated;
revoke all on table public.phil_notify_prefs from service_role;
grant select on table public.phil_notify_prefs to authenticated;
grant insert (
  nonprofit_id, user_id, inbox_enabled, sms_enabled, email_enabled,
  quiet_start_minute, quiet_end_minute, timezone, daily_cap
) on table public.phil_notify_prefs to authenticated;
grant update (
  nonprofit_id, user_id, inbox_enabled, sms_enabled, email_enabled,
  quiet_start_minute, quiet_end_minute, timezone, daily_cap
) on table public.phil_notify_prefs to authenticated;
grant select, insert, update, delete on table public.phil_notify_prefs to service_role;

drop policy if exists phil_notify_prefs_select_own on public.phil_notify_prefs;
create policy phil_notify_prefs_select_own on public.phil_notify_prefs
  as permissive for select to authenticated
  using (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notify_prefs.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notify_prefs.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notify_prefs.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_notify_prefs_insert_own on public.phil_notify_prefs;
create policy phil_notify_prefs_insert_own on public.phil_notify_prefs
  as permissive for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notify_prefs.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notify_prefs.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notify_prefs.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_notify_prefs_update_own on public.phil_notify_prefs;
create policy phil_notify_prefs_update_own on public.phil_notify_prefs
  as permissive for update to authenticated
  using (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notify_prefs.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notify_prefs.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notify_prefs.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notify_prefs.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notify_prefs.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notify_prefs.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

comment on policy phil_notify_prefs_select_own on public.phil_notify_prefs is
  'Own row, while the caller holds a seat in the org (active team row, active admin '
  'row, or owner). 2026-10-12.';
comment on policy phil_notify_prefs_insert_own on public.phil_notify_prefs is
  'Create only your own row, only for an org where you hold a seat. 2026-10-12.';
comment on policy phil_notify_prefs_update_own on public.phil_notify_prefs is
  'Change only your own row while you hold a seat; keys are frozen by trigger. 2026-10-12.';

-- ---------------------------------------------------------------------------
-- 3. public.phil_notifications
-- ---------------------------------------------------------------------------

create table if not exists public.phil_notifications (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_kind text not null
    constraint phil_notifications_source_kind_check
    check (source_kind in ('task_run', 'work_item', 'system')),
  source_id text
    constraint phil_notifications_source_id_length
    check (source_id is null or char_length(source_id) between 1 and 200),
  dedupe_key text not null
    constraint phil_notifications_dedupe_key_length
    check (char_length(dedupe_key) between 1 and 200),
  title text not null
    constraint phil_notifications_title_length
    check (char_length(btrim(title)) between 1 and 140),
  body text
    constraint phil_notifications_body_length
    check (body is null or char_length(body) <= 1000),
  urgency text not null default 'info'
    constraint phil_notifications_urgency_check
    check (urgency in ('info', 'action', 'urgent')),
  link_path text
    constraint phil_notifications_link_path_relative
    check (
      link_path is null
      or (
        char_length(link_path) <= 500
        and left(link_path, 1) = '/'
        and left(link_path, 2) <> '//'
        and strpos(link_path, chr(92)) = 0
      )
    ),
  delivery jsonb not null default '{}'::jsonb
    constraint phil_notifications_delivery_object
    check (jsonb_typeof(delivery) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint phil_notifications_dedupe_key unique (nonprofit_id, user_id, dedupe_key)
);

comment on table public.phil_notifications is
  'Phil inbox. One row per (organization, recipient, dedupe_key). Written only by the '
  'service role; a recipient reads their own rows while they hold a seat and may set '
  'read_at, nothing else. delivery holds the server-written per-channel outcome, '
  '{sms:{status,at}, email:{status,at}}. 2026-10-12.';
comment on column public.phil_notifications.link_path is
  'In-app path only: starts with one slash, never //, no backslash, so it can never '
  'name another origin.';
comment on column public.phil_notifications.delivery is
  'Server-written per-channel outcome: {sms:{status,at}, email:{status,at}}. Browser holds no grant on it.';

create index if not exists phil_notifications_inbox
  on public.phil_notifications (user_id, nonprofit_id, created_at desc)
  where deleted_at is null;

create index if not exists phil_notifications_unread
  on public.phil_notifications (user_id, nonprofit_id)
  where read_at is null and deleted_at is null;

alter table public.phil_notifications enable row level security;

drop trigger if exists phil_notifications_updated_at on public.phil_notifications;
create trigger phil_notifications_updated_at
  before update on public.phil_notifications
  for each row execute function public.update_updated_at_column();

revoke all on table public.phil_notifications from public;
revoke all on table public.phil_notifications from anon;
revoke all on table public.phil_notifications from authenticated;
revoke all on table public.phil_notifications from service_role;
grant select on table public.phil_notifications to authenticated;
grant update (read_at) on table public.phil_notifications to authenticated;
grant select, insert, update, delete on table public.phil_notifications to service_role;

drop policy if exists phil_notifications_select_own on public.phil_notifications;
create policy phil_notifications_select_own on public.phil_notifications
  as permissive for select to authenticated
  using (
    user_id = (select auth.uid())
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notifications.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notifications.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notifications.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists phil_notifications_update_read_own on public.phil_notifications;
create policy phil_notifications_update_read_own on public.phil_notifications
  as permissive for update to authenticated
  using (
    user_id = (select auth.uid())
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = phil_notifications.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = phil_notifications.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = phil_notifications.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    user_id = (select auth.uid())
    and deleted_at is null
  );

comment on policy phil_notifications_select_own on public.phil_notifications is
  'Recipient reads their own live notifications while they hold a seat in the org '
  '(active team row, active admin row, or owner). 2026-10-12.';
comment on policy phil_notifications_update_read_own on public.phil_notifications is
  'Recipient marks their own notification read or unread. The column grant limits the '
  'browser to read_at; every other column is server-written. 2026-10-12.';

-- ---------------------------------------------------------------------------
-- 4. Fail closed: abort unless RLS, grants and policies are exactly as stated.
-- ---------------------------------------------------------------------------

do $$
declare
  v_tbl text;
  v_priv text;
  v_col text;
begin
  foreach v_tbl in array array['public.phil_notify_prefs', 'public.phil_notifications'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = v_tbl::regclass) then
      raise exception '%: row level security is off', v_tbl;
    end if;
    foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('anon', v_tbl, v_priv) then
        raise exception '%: anon holds %', v_tbl, v_priv;
      end if;
      if has_any_column_privilege('anon', v_tbl, 'SELECT')
         or has_any_column_privilege('anon', v_tbl, 'INSERT')
         or has_any_column_privilege('anon', v_tbl, 'UPDATE') then
        raise exception '%: anon holds a column privilege', v_tbl;
      end if;
    end loop;
    if not has_table_privilege('authenticated', v_tbl, 'SELECT') then
      raise exception '%: authenticated lost SELECT', v_tbl;
    end if;
    foreach v_priv in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege('authenticated', v_tbl, v_priv) then
        raise exception '%: authenticated holds table-level %', v_tbl, v_priv;
      end if;
    end loop;
    foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if not has_table_privilege('service_role', v_tbl, v_priv) then
        raise exception '%: service_role lacks %', v_tbl, v_priv;
      end if;
    end loop;
    if exists (
      select 1 from pg_policy p
       where p.polrelid = v_tbl::regclass
         and (p.polroles = '{0}'::oid[]
              or 'anon'::regrole::oid = any (p.polroles)
              or p.polcmd in ('d', '*'))
    ) then
      raise exception '%: a policy reaches PUBLIC or anon, or grants DELETE or ALL', v_tbl;
    end if;
  end loop;

  -- phil_notifications: the browser may change read_at and nothing else.
  if not has_column_privilege('authenticated', 'public.phil_notifications', 'read_at', 'UPDATE') then
    raise exception 'phil_notifications: authenticated cannot update read_at';
  end if;
  foreach v_col in array array['nonprofit_id', 'user_id', 'source_kind', 'source_id', 'dedupe_key',
                               'title', 'body', 'urgency', 'link_path', 'delivery', 'created_at',
                               'updated_at', 'deleted_at', 'id'] loop
    if has_column_privilege('authenticated', 'public.phil_notifications', v_col, 'UPDATE') then
      raise exception 'phil_notifications: authenticated may update %', v_col;
    end if;
    if has_column_privilege('authenticated', 'public.phil_notifications', v_col, 'INSERT') then
      raise exception 'phil_notifications: authenticated may insert %', v_col;
    end if;
  end loop;
  if exists (
    select 1 from pg_policy p
     where p.polrelid = 'public.phil_notifications'::regclass and p.polcmd = 'a'
  ) then
    raise exception 'phil_notifications: an INSERT policy exists; writes are service role only';
  end if;

  -- phil_notify_prefs: the browser never writes id, tenant_id, timestamps or deleted_at.
  foreach v_col in array array['id', 'created_at', 'updated_at', 'deleted_at'] loop
    if has_column_privilege('authenticated', 'public.phil_notify_prefs', v_col, 'UPDATE')
       or has_column_privilege('authenticated', 'public.phil_notify_prefs', v_col, 'INSERT') then
      raise exception 'phil_notify_prefs: authenticated may write %', v_col;
    end if;
  end loop;

  -- Functions: nothing executable by PUBLIC or anon.
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid in ('_internal.phil_is_iana_timezone(text)'::regprocedure,
                     '_internal.phil_notify_prefs_keys_immutable()'::regprocedure)
       and (a.grantee = 0 or a.grantee = 'anon'::regrole::oid)
  ) then
    raise exception 'phil notifications: a helper function is executable by PUBLIC or anon';
  end if;
  if not has_function_privilege('authenticated', '_internal.phil_is_iana_timezone(text)', 'EXECUTE') then
    raise exception 'phil_notify_prefs: authenticated cannot run the timezone check';
  end if;
end $$;
