-- Let the probe and the watchdog write the values they actually write.
--
-- Two migrations shipped on 2026-08-02 that insert a literal their target
-- column's CHECK forbids. Both were live on prod and both failed silently in a
-- way that removed a safety net rather than raising one:
--
--   prod_truth_heartbeat.status  allowed ('pass','fail')
--     The probe idle-gate writes 'idle' when there is no real traffic, so the
--     cheap heartbeat that keeps prod_truth_watchdog quiet never landed. The
--     cost gate worked (no paid model call) while the liveness signal it was
--     supposed to preserve did not.
--
--   prod_truth_alerts.kind       allowed ('probe_failed','probe_silent','recovered')
--     phil_grader_watchdog writes 'grader_stalled'. Every run aborted on the
--     constraint, and because the aborted transaction ALSO rolled back the
--     net.http_post email enqueue, the dead-man never fired once, including
--     through the multi-day grader stall it exists to catch.
--
-- Widening the enum is the right fix rather than changing the written value:
-- 'idle' and 'grader_stalled' are real, distinct states that the monitoring
-- model needs to express. Collapsing 'idle' into 'pass' would assert the probe
-- checked something when it deliberately did not, which is the class of false
-- green the whole prod-truth signal exists to avoid.
--
-- Additive: widening a CHECK can only admit rows a narrower one rejected, so no
-- existing row can violate the new constraint.

alter table public.prod_truth_heartbeat
  drop constraint if exists prod_truth_heartbeat_status_check;
alter table public.prod_truth_heartbeat
  add constraint prod_truth_heartbeat_status_check
  check (status in ('pass', 'fail', 'idle'));

comment on column public.prod_truth_heartbeat.status is
  'pass = probed and healthy. fail = probed and broken. idle = deliberately not probed (no real traffic), which is NOT a health claim.';

alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_kind_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_kind_check
  check (kind in ('probe_failed', 'probe_silent', 'recovered', 'grader_stalled'));
