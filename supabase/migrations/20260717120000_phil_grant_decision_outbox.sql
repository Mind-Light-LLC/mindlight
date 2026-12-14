-- Phil grant-decision outbox emitter: the emit half of the continual-loop close
-- for grants (verify -> learn). Companion to the shipped keystone mapping
-- (_shared/philOutcome/grantCorroboration.ts) and the planned outbox reaction.
--
-- WHY
--   The continual loop today only records L0 / self_attested outcomes (Phil
--   claims it executed an action), which at near-zero learning weight barely
--   moves the per-org posterior. The real signal is whether a grant Phil DRAFTED
--   was actually awarded. This trigger turns a real grant decision into an outbox
--   event so the recorder can grade Phil's draft-time prediction against the
--   funder's actual decision at a real verification level (L2, cross_source).
--
-- WHAT
--   AFTER UPDATE on public.nonprofit_grant_applications. Emits
--   grant_application.decided EXACTLY ONCE per transition into a terminal
--   decision (awarded / declined / rejected), and ONLY for a row that Phil
--   drafted (phil_drafted_at IS NOT NULL) and a human approved (approved_at
--   IS NOT NULL). A row that was never Phil-drafted or never human-approved is
--   not a governed Phil action and emits nothing, so the event stream carries
--   only recordable outcomes. The payload is grant OUTCOME FACTS only (ids,
--   status, amounts, decision date, match score): no donor PII, no actor ids.
--
-- FAIL-SAFE (mirrors 20260610120100_outbox_event_spine.sql)
--   The emit is wrapped in BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE WARNING,
--   so a grant write is NEVER rolled back or slowed because the outbox insert
--   failed. Pathological outbox breakage degrades to a missing learning event
--   plus a pg warning, never to a blocked grant update.
--
-- GOVERNANCE NOTE (the open decision this migration does NOT resolve)
--   Grants do NOT flow through phil_work_items; they are governed by their own
--   human approval (approved_by_user / approved_at) and submission
--   (submitted_date). The phil-outcome-recorder's gate currently REQUIRES an
--   executed phil_work_items row, which a grant outcome cannot supply. Closing
--   the loop therefore also needs a recorder gate that accepts grant-native
--   governance (the approved grant application) for action_kind 'grant_outcome'.
--   That is an approval-shape change (escalate-class) and is intentionally NOT
--   in this migration; this file only emits the decision fact. Until the gate
--   change lands, the emitted event is recorded-or-rejected by the recorder's
--   existing gate; it never writes an ungoverned outcome.
--
-- ESCALATE-CLASS: new AFTER trigger on a grant table. BUILD AND VERIFY ON A
-- BRANCH ONLY; the human gates the deploy. Do NOT apply to any remote here.

-- Terminal grant decisions worth grading. Kept in sync with
-- DECIDED_GRANT_STATUSES in _shared/philOutcome/grantCorroboration.ts.
create or replace function audit.outbox_on_grant_decided()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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
          'decision_date', new.decision_date,
          'grant_opportunity_id', new.grant_opportunity_id,
          'match_score', new.match_score),
        1,
        'mindlight',
        new.id::text);
    exception when others then
      raise warning 'outbox_on_grant_decided: emit failed for grant application % (%); parent write preserved',
        new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

comment on function audit.outbox_on_grant_decided() is
  'AFTER UPDATE on public.nonprofit_grant_applications: emits '
  'grant_application.decided once per transition into a terminal decision '
  '(awarded / declined / rejected) for a Phil-drafted, human-approved grant. '
  'Payload is outcome facts only (no PII, no actor ids). Fail-safe: emit '
  'wrapped so a grant write is never rolled back by an outbox failure.';

drop trigger if exists trg_outbox_grant_decided on public.nonprofit_grant_applications;
create trigger trg_outbox_grant_decided
  after update on public.nonprofit_grant_applications
  for each row
  execute function audit.outbox_on_grant_decided();

-- end of migration: phil_grant_decision_outbox
