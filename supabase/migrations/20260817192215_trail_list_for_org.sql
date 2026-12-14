-- The read path that lets the Knowledge Hub audit feed show the Trail.
--
-- WHY A FUNCTION AND NOT A QUERY. `audit.outbox_events` lives in the `audit`
-- schema, and PostgREST exposes only `public`. Introspected 2026-08-17: the
-- entire public surface over the outbox is claim_outbox_events,
-- emit_outbox_event, mark_outbox_delivered, record_outbox_failure,
-- record_outbox_reaction_success and outbox_redact_for_user. Every one is a
-- dispatcher or GDPR primitive; `outbox_redact_for_user` in particular RETURNS
-- INTEGER, a count of redacted rows, and is not a reader. So the Edge function
-- cannot read the Trail at all today, by any route.
--
-- REACHABILITY, stated before the code per .claude/rules/security-truth.md:
--
--   WHO MAY CALL IT: service_role only. EXECUTE is revoked from PUBLIC, anon
--   and authenticated in this same migration, because every new function is
--   born granted to PUBLIC in this database.
--
--   WHAT PROVES IT: the revoke and grant below, re-read by object after apply.
--
--   WHY THAT IS SUFFICIENT: the only caller is `phil-ops`'s
--   `org-activity-list`, which runs `getAuthenticatedActor(req, nonprofitId,
--   'viewer')` BEFORE reaching this function. Tenant isolation is therefore
--   enforced twice: the caller verifies membership, and this function's own
--   predicate is `tenant_id = p_nonprofit_id` with no OR branch and no default.
--   A null or empty tenant returns zero rows rather than everything.
--
-- WHAT IT DELIBERATELY DOES NOT DO. It returns `payload` whole to the SERVER.
-- The field-level allowlist that decides what reaches a browser lives in
-- `supabase/functions/_shared/philTrailSource.ts`, in one readable table, and
-- runs before the response is assembled. Splitting the allowlist between SQL
-- and TypeScript would give it two homes and no single place to review, which
-- is how a redaction rule rots. Payload never leaves the server unprojected
-- because the only caller projects it.
--
-- Live payloads carry donor_email, donor_name, stripe_payment_intent_id and
-- subject_profile_id, so that projection is a real boundary, not hygiene.
--
-- KEYSET, not offset: `p_before` is the previous page's oldest occurred_at, so
-- the feed's existing per-source cursor works unchanged.
--
-- ADDITIVE: one function. No table, column, policy or grant on any table.
--
-- No explicit commit in this file.

create or replace function public.trail_list_for_org(
  p_nonprofit_id text,
  p_before       timestamptz default null,
  p_limit        integer default 50
)
returns table (
  id             uuid,
  occurred_at    timestamptz,
  event_type     text,
  aggregate_type text,
  aggregate_id   text,
  payload        jsonb,
  created_by     uuid,
  actor_kind     text
)
language sql
stable
security definer
set search_path to ''
as $$
  select e.id, e.occurred_at, e.event_type, e.aggregate_type, e.aggregate_id,
         e.payload, e.created_by, e.actor_kind
  from audit.outbox_events e
  where e.tenant_id = p_nonprofit_id
    and p_nonprofit_id is not null
    and p_nonprofit_id <> ''
    and (p_before is null or e.occurred_at < p_before)
  order by e.occurred_at desc, e.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

comment on function public.trail_list_for_org(text, timestamptz, integer) is
  'Tenant-scoped keyset read over audit.outbox_events for the Knowledge Hub '
  'audit feed. service_role ONLY: the caller (phil-ops org-activity-list) has '
  'already verified viewer membership for the org. Returns payload whole to the '
  'SERVER; the field allowlist that decides what reaches a browser lives in '
  'philTrailSource.ts and runs before the response. Exists because the audit '
  'schema is not exposed to PostgREST and no reader over the outbox existed.';

revoke execute on function public.trail_list_for_org(text, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.trail_list_for_org(text, timestamptz, integer)
  to service_role;
