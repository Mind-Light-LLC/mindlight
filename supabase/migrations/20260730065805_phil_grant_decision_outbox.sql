-- ESCALATE-CLASS (branch-only). Do NOT auto-apply to production.
-- The human signs the prod apply (apply the migration, then `npm run
-- types:supabase` and `npm run ship:edge` as one atomic step so the deployed
-- outbox-dispatcher can react to the new event type).
--
-- Grant decision -> outbox event (grant-specific RECORD side of the continual
-- learning loop). Emits `grant_application.decided` when a
-- nonprofit_grant_applications row transitions INTO a decided status
-- (awarded / declined / rejected) AND was Phil-drafted AND is human-approved.
-- The outbox-dispatcher's `grant_outcome_corroboration` reaction turns this into
-- a phil-outcome-recorder call, closing the grant learning loop.
--
-- Additive only: creates one trigger function + one trigger. Alters no existing
-- column, and does not touch the existing public.on_grant_status_change trigger
-- (the two coexist; this one only emits an outbox event). Fail-safe: the emit is
-- wrapped so a failure NEVER rolls back the grant update. Idempotent
-- (create or replace; drop trigger if exists then create). Payload carries
-- outcome facts only (no PII). search_path is pinned per the emit_event
-- convention.

-- ---------------------------------------------------------------------------
-- Trigger function: emit grant_application.decided into the outbox
-- ---------------------------------------------------------------------------
create or replace function audit.outbox_on_grant_decided()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Fire ONLY on a transition INTO a decided status, and ONLY for a
  -- Phil-drafted, human-approved application. A tenantless application (no
  -- nonprofit_id) cannot be scoped to a tenant, so skip it.
  if new.status in ('awarded', 'declined', 'rejected')
     and old.status is distinct from new.status
     and new.phil_drafted_at is not null
     and new.approved_at is not null
     and new.nonprofit_id is not null then
    begin
      perform audit.emit_event(
        new.nonprofit_id,
        'grant_application.decided',
        'grant_application',
        new.id::text,
        jsonb_build_object(
          'application_id', new.id,
          'nonprofit_id', new.nonprofit_id,
          'status', new.status,
          'amount_requested', new.amount_requested,
          'amount_awarded', new.amount_awarded,
          'match_score', new.match_score,
          'decision_date', new.decision_date),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_grant_decided: emit failed for application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_grant_decided() is
  'AFTER UPDATE on public.nonprofit_grant_applications: emits '
  'grant_application.decided exactly once per transition into a decided status '
  '(awarded / declined / rejected), gated on phil_drafted_at and approved_at '
  'being set (human-approved, Phil-drafted only). The dispatcher''s '
  'grant_outcome_corroboration reaction turns this into a phil-outcome-recorder '
  'call (the grant learning loop''s RECORD side). Payload is outcome facts only '
  '(no PII). Swallows its own failure (warning only) so a grant update is never '
  'blocked by outbox trouble.';

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------
drop trigger if exists trg_outbox_grant_decided on public.nonprofit_grant_applications;
create trigger trg_outbox_grant_decided
  after update on public.nonprofit_grant_applications
  for each row
  execute function audit.outbox_on_grant_decided();
