-- Close the `authenticated` half of the SECURITY DEFINER RPC surface.
--
-- The first pass (20260725000000_revoke_definer_rpc_surface.sql) covered the 27
-- anon-reachable definer functions. This one covers the rest: every definer
-- function in `public` that `authenticated` can execute. A SECURITY DEFINER
-- function runs as its owner and bypasses RLS, so the multi-tenant question is
-- not "is RLS on" but "does the body filter by nonprofit_id itself". Any that
-- does not lets one signed-in customer read or write another customer's data.
--
-- The full `authenticated`-executable set is 58 functions, and every
-- anon-executable one is a subset of it. Classification of all 58 lives in
-- docs/engineering/SECURITY_DEFINER_RPC_AUDIT.md.
--
-- Two kinds of change here, both narrow:
--   1. Three function bodies whose guards are real but wrong. No signature or
--      return type changes, so no caller contract moves.
--   2. Four functions revoked outright. Each takes a tenant id as a parameter
--      and performs no caller check at all, and each was confirmed to have zero
--      callers in src/, supabase/functions/, api/ and scripts/, zero references
--      from RLS policies, zero references from other functions, and zero cron
--      jobs. The generated src/types/supabase.ts mentions them, but a generated
--      type is not a caller.
--
-- Deliberately NOT touched here, and carried forward in the audit doc: the
-- unguarded functions that DO have live callers, because closing those needs an
-- application change alongside the SQL, not a revoke.

-- ── 1. refresh_foundation_matches_for_nonprofit: deny, do not skip ───────────
-- The membership check sat inside `if auth.uid() is not null then ...`, so a
-- caller with a null auth.uid() skipped the guard entirely and fell through to
-- the write. The anon grant was already removed, which closes the reachable
-- hole, but a guard that fails OPEN on a null identity is the wrong shape to
-- leave in the tree: it re-opens the moment anything else can reach it.
-- The guard is now unconditional. The authenticated path is unchanged, and it
-- already checked status = 'active'.

create or replace function public.refresh_foundation_matches_for_nonprofit(
  p_nonprofit_id text,
  p_limit integer default 50
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required to refresh foundation matches'
      using errcode = '42501';
  end if;

  if not exists (select 1 from public.nonprofit_team t
    where t.nonprofit_id = p_nonprofit_id and t.profile_id = auth.uid() and t.status = 'active') then
    raise exception 'Not authorized to refresh foundation matches for this nonprofit'
      using errcode = '42501';
  end if;

  insert into public.foundation_nonprofit_matches as m (
    foundation_ein, nonprofit_id, match_score, match_reasons, similar_grantees_count,
    similar_grantees_examples, recommended_grant_size_min, recommended_grant_size_max,
    recommended_approach, calculated_at)
  select r.foundation_ein, p_nonprofit_id, r.match_score,
    jsonb_build_object('geographic', r.geographic_score, 'topic', r.topic_score,
      'track_record', r.track_record_score, 'embedding', r.embedding_score,
      'examples', r.matched_grant_examples),
    r.matched_grants_count,
    (select array_agg(x->>'recipient_name') from jsonb_array_elements(r.matched_grant_examples) x),
    r.recommended_grant_size_min, r.recommended_grant_size_max, r.recommended_approach, now()
  from public.match_foundations_for_nonprofit(p_nonprofit_id, p_limit, 1) r
  on conflict (foundation_ein, nonprofit_id) do update set
    match_score = excluded.match_score, match_reasons = excluded.match_reasons,
    similar_grantees_count = excluded.similar_grantees_count,
    similar_grantees_examples = excluded.similar_grantees_examples,
    recommended_grant_size_min = excluded.recommended_grant_size_min,
    recommended_grant_size_max = excluded.recommended_grant_size_max,
    recommended_approach = excluded.recommended_approach, calculated_at = now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

-- ── 2. Phil LLM health: a role row is not membership ─────────────────────────
-- Both functions matched on nonprofit_team.role alone and omitted
-- status = 'active'. A removed or suspended member whose row still reads
-- 'owner' therefore kept read access to their former organization's Phil
-- telemetry: request volume, success and failure counts, and estimated spend.
-- Deactivation is the control that is supposed to end that, and it did not.
-- Every other membership check in this schema pairs role with status; these two
-- were the outliers.

create or replace function public.get_phil_llm_health(nonprofit_id_in text)
returns table(
  nonprofit_id text,
  success_count bigint,
  failure_count bigint,
  total_count bigint,
  success_rate numeric,
  total_cost_usd_estimate numeric,
  bucket_breakdown jsonb
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not exists (
    select 1
      from public.nonprofit_team
     where nonprofit_team.nonprofit_id = nonprofit_id_in
       and nonprofit_team.profile_id = auth.uid()
       and nonprofit_team.status = 'active'
       and nonprofit_team.role = any (array['owner', 'admin', 'executive_director'])
  ) then
    raise exception 'not authorized to read phil llm health for nonprofit %', nonprofit_id_in
      using errcode = '42501';
  end if;

  return query
    select
      v.nonprofit_id,
      v.success_count,
      v.failure_count,
      v.total_count,
      v.success_rate,
      v.total_cost_usd_estimate,
      v.bucket_breakdown
    from public.phil_llm_health_15min v
   where v.nonprofit_id = nonprofit_id_in;
end;
$function$;

create or replace function public.is_phil_llm_health_viewer(nonprofit_id_in text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
      from public.nonprofit_team
     where nonprofit_team.nonprofit_id = nonprofit_id_in
       and nonprofit_team.profile_id = auth.uid()
       and nonprofit_team.status = 'active'
       and nonprofit_team.role = any (array['owner', 'admin', 'executive_director'])
  );
$function$;

-- ── 3. Unguarded, tenant-parameterised, and unused: revoke ───────────────────
-- Each of these takes the tenant (or user) it operates on as a parameter and
-- never consults auth.uid(). Under SECURITY DEFINER that makes the parameter
-- the only thing deciding whose data is touched, which means any signed-in
-- caller can name any other organization.

-- Reads another organization's Phil usage: interaction volume, distinct user
-- count, satisfaction ratings and grant-writing session counts, for any
-- nonprofit id. `where nonprofit_id = np_id` is the whole of its scoping.
revoke execute on function public.get_phil_analytics(np_id text, days integer) from anon, authenticated;

-- Reads any user's unread chat-notification count in any organization:
-- `where user_id = p_user_id and nonprofit_id = p_nonprofit_id`, with nothing
-- tying p_user_id to the caller.
revoke execute on function public.get_unread_chat_count(p_nonprofit_id text, p_user_id uuid) from anon, authenticated;

-- Sets nonprofit_agent_usage.storage_bytes to a caller-supplied value for any
-- nonprofit id (`set storage_bytes = bytes_used`, not an increment). That is a
-- direct write to another organization's quota accounting: zero it to escape a
-- storage limit, or inflate it to lock that organization out of uploads.
revoke execute on function public.update_storage_usage(np_id text, bytes_used bigint) from anon, authenticated;

-- Walks every nonprofit with a mission embedding and writes
-- nonprofit_relationships rows for each near neighbour. No caller check, no
-- tenant scope, and a nested pgvector scan per row, so it is both a global
-- write and an unmetered compute amplifier that any signed-in user can trigger
-- in a loop.
revoke execute on function public.auto_discover_relationships(sim_threshold double precision, max_neighbors integer, batch_limit integer) from anon, authenticated;

-- ── 4. The last four trigger functions ──────────────────────────────────────
-- Pass 1 revoked the 11 trigger functions that `anon` could reach. These four
-- are the same shape but were only granted to `authenticated`, so they were out
-- of that pass's scope. A trigger fires on table privilege, never on EXECUTE of
-- the trigger function, so removing these grants cannot stop a trigger. It only
-- removes them from the /rest/v1/rpc/ surface, where they do not belong.

revoke execute on function public.set_dashboard_entity_creator() from anon, authenticated;
revoke execute on function public.audit_dashboard_entity_created() from anon, authenticated;
revoke execute on function public.event_rsvps_fill_nonprofit_id() from anon, authenticated;
revoke execute on function public.notify_team_on_message() from anon, authenticated;
