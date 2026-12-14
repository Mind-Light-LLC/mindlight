-- 20261210154632_teammate_activity_audit.sql
--
-- Allocated by: npm run migrations:new -- teammate_activity_audit
--
-- Teammate activity, audit side (Phil thread 5, "what did Maria do this week").
-- Cell T4. Preflight: .claude/plans/teammate-activity-audit-coverage/schema-attestation.md
--
-- THREE CHANGES
--
--   1. public.grant_application_sections gets an audit trigger. Introspected
--      2026-12-10: the table had no audit trigger at all, so a section rewrite
--      or a status move (drafting to done) left no record of who did it.
--
--   2. public.fn_audit_log_slim() records WORD COUNTS of the heavy text fields
--      it already names, in a new metadata key `heavy_field_words`:
--        { "<field>": { "before": <words or null>, "after": <words or null> } }
--      Dishant, decision #8, 2026-12-10: word counts of edits may be stored in
--      the audit log. COUNTS ONLY. The text, and any diff of the text, never
--      reaches audit_logs; heavy fields are still stripped from both snapshots
--      exactly as before. A heavy field that is not a string (a jsonb array or
--      object such as cited_evidence) gets no count at all.
--
--      The body is otherwise the live body (md5 3771435c...): the actor
--      resolver from 20260817152911 (resolve_actor_id / resolve_actor_kind) is
--      kept verbatim, and the writer stays fail-closed. One more optional
--      trigger argument, TG_ARGV[1], names fields whose change alone is not an
--      audit event. Every existing trigger passes no second argument, so its
--      behaviour is unchanged apart from the new metadata key.
--
--      Why the ignore list: grant_application_sections takes autosaves, and its
--      BEFORE UPDATE trigger sets updated_at = now() on every save. Without the
--      ignore list an autosave that changed nothing would still write an audit
--      row (changed_fields = [updated_at]) and flood the log.
--
--   3. public.trail_list_for_actor(...) lists one person's audit rows in one
--      organization, plus the index it reads through.
--
-- REACHABILITY of trail_list_for_actor, stated before the code
-- (.claude/rules/security-truth.md):
--
--   WHO MAY CALL IT: authenticated (and service_role), never anon or PUBLIC.
--   The caller is auth.uid(), read inside the function. A call with no
--   signed-in user (anon, or the service role without a user's JWT) is
--   refused, so an Edge caller must forward the user's JWT. The function does
--   not trust any caller-supplied identity.
--
--   THE SEAT RULE, enforced inside: the caller may list their OWN rows if they
--   hold a seat in the organization (stakeholder_is_nonprofit_member: active
--   team row, active admin row, or owner). Anyone else's rows only if the
--   caller is an organization admin by the rule in
--   supabase/functions/_shared/orgAdminRole.ts: platform admin, the
--   organization's owner (nonprofits.owner_id), or an ACTIVE team role of
--   owner, founder, executive_director or admin. The role half goes through
--   the existing user_has_capability helper with a NULL capability, which
--   leaves only its role branch able to pass (NULL = ANY(...) is never true).
--   Every other case raises insufficient_privilege (42501).
--
--   WHY SECURITY DEFINER: the audit_logs SELECT policy admits a platform
--   admin, the row's own user, or an active nonprofit_admins row. It does not
--   admit the leadership team roles that the product treats as admins, and
--   nonprofit_admins holds 3 rows on production. An invoker function would
--   therefore refuse almost every real admin. No policy is widened to fix
--   that; instead the function checks the seat itself, search_path is '', and
--   every name is schema qualified.
--
--   WHAT IT RETURNS: the spine of each row, never the snapshots. id, time,
--   action, status, actor_kind, and from metadata only entity_type,
--   entity_id, changed_fields, heavy_fields_changed and heavy_field_words.
--   original_data and proposed_data (full rows for fn_audit_log tables, which
--   can hold donor details) are not returned; a caller that needs a field goes
--   through its own allowlist.
--
-- THE INDEX is a plain CREATE INDEX, not CONCURRENTLY, because the land
-- applies each file inside one transaction. audit_logs is about 42k rows; the
-- build holds a SHARE lock (audited writes wait) for the length of one scan.
--
-- ADDITIVE: one trigger, one index, one new function, one function body
-- replaced in place. No drop, no backfill, no column change, no policy change,
-- RLS untouched. No explicit commit in this file.

-- ---------------------------------------------------------------------------
-- 1. The slim audit writer, with word counts and an optional ignore list
-- ---------------------------------------------------------------------------

create or replace function public.fn_audit_log_slim()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_heavy         text[] := coalesce(string_to_array(coalesce(tg_argv[0], ''), ','), '{}');
  v_ignore        text[] := coalesce(string_to_array(coalesce(tg_argv[1], ''), ','), '{}');
  v_old           jsonb;
  v_new           jsonb;
  v_changed       text[] := '{}';
  v_heavy_changed text[] := '{}';
  v_key           text;
  v_nonprofit_id  text;
  v_entity_id     text;
  v_actor         uuid;
  v_words         jsonb := '{}';
  v_before        jsonb;
  v_after         jsonb;
begin
  v_old := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;

  if tg_op = 'DELETE' then
    v_nonprofit_id := old.nonprofit_id;
    v_entity_id := old.id::text;
  else
    v_nonprofit_id := new.nonprofit_id;
    v_entity_id := new.id::text;
  end if;

  v_actor := public.resolve_actor_id(null, coalesce(v_new, v_old));

  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      -- A field on the ignore list (TG_ARGV[1]) moving on its own is not an
      -- audit event. It still rides in both snapshots.
      continue when v_key = any (v_ignore);
      if v_new -> v_key is distinct from v_old -> v_key then
        if v_key = any (v_heavy) then
          v_heavy_changed := array_append(v_heavy_changed, v_key);
        else
          v_changed := array_append(v_changed, v_key);
        end if;
      end if;
    end loop;

    if array_length(v_changed, 1) is null and array_length(v_heavy_changed, 1) is null then
      return new;
    end if;
  end if;

  -- Word counts of heavy text fields: the changed ones on UPDATE, every one
  -- present on INSERT or DELETE. Counts only; the text never leaves its row.
  foreach v_key in array (case when tg_op = 'UPDATE' then v_heavy_changed else v_heavy end) loop
    v_before := v_old -> v_key;
    v_after := v_new -> v_key;
    if (jsonb_typeof(v_before) = 'string' or jsonb_typeof(v_after) = 'string')
       and coalesce(jsonb_typeof(v_before), 'null') in ('string', 'null')
       and coalesce(jsonb_typeof(v_after), 'null') in ('string', 'null') then
      v_words := v_words || jsonb_build_object(v_key, jsonb_build_object(
        'before', case when jsonb_typeof(v_before) = 'string'
          then (select count(*) from regexp_matches(v_before #>> '{}', '\S+', 'g'))::int end,
        'after', case when jsonb_typeof(v_after) = 'string'
          then (select count(*) from regexp_matches(v_after #>> '{}', '\S+', 'g'))::int end));
    end if;
  end loop;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, actor_kind, metadata
  )
  values (
    v_actor,
    v_nonprofit_id,
    tg_table_name || '_' || lower(tg_op),
    'completed',
    case when v_old is null then null else v_old - v_heavy end,
    case when v_new is null then null else v_new - v_heavy end,
    public.resolve_actor_kind(v_actor, tg_table_name),
    jsonb_build_object(
      'entity_type', tg_table_name,
      'entity_id', v_entity_id,
      'changed_fields', to_jsonb(v_changed),
      'heavy_fields_changed', to_jsonb(v_heavy_changed),
      'heavy_field_words', v_words,
      'excluded_fields', to_jsonb(v_heavy),
      'source', 'db-trigger-slim')
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

comment on function public.fn_audit_log_slim() is
  'Audit writer that records the FACT and the CHANGED FIELDS of a row change '
  'while stripping heavy bodies (large text and jsonb) from the snapshots. The '
  'heavy column names are passed as TG_ARGV[0], comma separated; TG_ARGV[1], '
  'optional, names fields whose change alone is not an audit event (updated_at '
  'on autosaved tables). For heavy text fields it stores WORD COUNTS before and '
  'after in metadata.heavy_field_words, never the text (decision #8, '
  '2026-12-10). Actor from resolve_actor_id, kind from resolve_actor_kind. '
  'Fail-closed by design: a write must not escape the audit log.';

-- Unchanged from 20260817062846: no browser role may execute the writer.
revoke all on function public.fn_audit_log_slim() from public;
revoke all on function public.fn_audit_log_slim() from anon;
revoke all on function public.fn_audit_log_slim() from authenticated;

-- ---------------------------------------------------------------------------
-- 2. grant_application_sections: INSERT + UPDATE + DELETE
--
-- Heavy: the drafted narrative, the question, the source context and the
-- evidence list. What remains in the snapshot is the spine: application,
-- title, order, kind, status, assignee, approver, limits and timestamps.
-- updated_at is ignored as a change on its own (autosaves).
-- ---------------------------------------------------------------------------

create or replace trigger tr_audit_slim_grant_sections
  after insert or update or delete on public.grant_application_sections
  for each row execute function public.fn_audit_log_slim(
    'draft_content,cited_evidence,source_context,question_text',
    'updated_at'
  );

-- ---------------------------------------------------------------------------
-- 3. One person's audit rows, with the seat rule inside
-- ---------------------------------------------------------------------------

create index if not exists idx_audit_logs_nonprofit_user_created
  on public.audit_logs (nonprofit_id, user_id, created_at desc);

create or replace function public.trail_list_for_actor(
  p_nonprofit_id text,
  p_actor        uuid,
  p_since        timestamptz default null,
  p_until        timestamptz default null,
  p_limit        integer default 50
)
returns table (
  id                   uuid,
  created_at           timestamptz,
  action               text,
  status               text,
  actor_kind           text,
  entity_type          text,
  entity_id            text,
  changed_fields       jsonb,
  heavy_fields_changed jsonb,
  heavy_field_words    jsonb
)
language plpgsql
stable
-- DEFINER because the audit_logs SELECT policy does not admit the leadership
-- team roles the product treats as admins (see the header). The seat rule
-- below is the gate; search_path is empty and every name is qualified.
security definer
set search_path to ''
as $$
#variable_conflict use_column
declare
  v_caller uuid := auth.uid();
  v_admin  boolean;
begin
  if v_caller is null then
    raise exception 'trail_list_for_actor: no signed-in caller'
      using errcode = '42501';
  end if;
  if p_nonprofit_id is null or p_nonprofit_id = '' or p_actor is null then
    raise exception 'trail_list_for_actor: organization and person are required'
      using errcode = '22023';
  end if;

  -- The org-admin rule (orgAdminRole.ts): platform admin, owner, or an active
  -- leadership team role. user_has_capability with a NULL capability passes
  -- only on profiles.role admin or the leadership role list.
  v_admin :=
    coalesce(public.user_has_capability(p_nonprofit_id, null::text), false)
    or exists (
      select 1 from public.nonprofits n
      where n.id = p_nonprofit_id and n.owner_id = v_caller)
    or exists (
      select 1 from public.profiles pr
      where pr.id = v_caller and pr.user_type = 'platform_admin');

  if not v_admin then
    if p_actor is distinct from v_caller then
      raise exception 'trail_list_for_actor: only an organization admin may list another person''s activity'
        using errcode = '42501';
    end if;
    if not coalesce(public.stakeholder_is_nonprofit_member(p_nonprofit_id), false) then
      raise exception 'trail_list_for_actor: caller holds no seat in this organization'
        using errcode = '42501';
    end if;
  end if;

  return query
  select a.id, a.created_at, a.action, a.status, a.actor_kind,
         a.metadata ->> 'entity_type',
         a.metadata ->> 'entity_id',
         a.metadata -> 'changed_fields',
         a.metadata -> 'heavy_fields_changed',
         a.metadata -> 'heavy_field_words'
  from public.audit_logs a
  where a.nonprofit_id = p_nonprofit_id
    and a.user_id = p_actor
    and (p_since is null or a.created_at >= p_since)
    and (p_until is null or a.created_at < p_until)
  order by a.created_at desc, a.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

comment on function public.trail_list_for_actor(text, uuid, timestamptz, timestamptz, integer) is
  'One person''s audit_logs rows in one organization, newest first, at most 200. '
  'Seat rule inside: the caller (auth.uid(), never a parameter) may list their own '
  'rows while holding a seat, and an organization admin (platform admin, owner, or '
  'an active owner, founder, executive_director or admin team role) may list '
  'anyone''s. Otherwise 42501. Returns the spine and change metadata only, never '
  'original_data or proposed_data. SECURITY DEFINER because the audit_logs policy '
  'does not admit leadership team roles. Phil thread 5, cell T4, 2026-12-10.';

revoke all on function public.trail_list_for_actor(text, uuid, timestamptz, timestamptz, integer)
  from public;
revoke all on function public.trail_list_for_actor(text, uuid, timestamptz, timestamptz, integer)
  from anon;
grant execute on function public.trail_list_for_actor(text, uuid, timestamptz, timestamptz, integer)
  to authenticated, service_role;

-- Prove the grants inside the same transaction, so a default-privilege change
-- that makes a revoke a no-op fails this migration rather than passing.
do $$
begin
  if has_function_privilege('anon', 'public.fn_audit_log_slim()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.fn_audit_log_slim()', 'EXECUTE') then
    raise exception 'revoke did not take: public.fn_audit_log_slim() is executable by a browser role';
  end if;
  if has_function_privilege('anon',
       'public.trail_list_for_actor(text, uuid, timestamptz, timestamptz, integer)', 'EXECUTE') then
    raise exception 'revoke did not take: public.trail_list_for_actor is executable by anon';
  end if;
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.grant_application_sections'::regclass
      and tgname = 'tr_audit_slim_grant_sections'
      and not tgisinternal) then
    raise exception 'tr_audit_slim_grant_sections was not created';
  end if;
end $$;
