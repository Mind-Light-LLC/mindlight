-- ============================================================================
-- Replay corpus: give the improvement loop a signal again, EVENT DRIVEN
-- ============================================================================
-- WHAT
--   1. Narrows public.phil_has_real_traffic so it does not count replay turns.
--   2. Creates public.phil_replay_attempts, the SPEND LEDGER. One row is written
--      BEFORE each paid turn, so the cap counts money committed rather than rows
--      that happened to persist.
--   3. Adds public.phil_replay_traffic_counts(), the counts the spend gate
--      reads, and DROPS public.phil_replay_is_due(), which only the removed
--      cron ever called.
--   4. Schedules NOTHING. The corpus is event driven only, so a month with no
--      deploys costs exactly $0. See section 4 for why the floor was removed.
--
--   No row is written by this file.
--
-- WHY THIS EXISTS
--   phil_turns ran 144 to 170 rows a day through 7/31 and about one a day since.
--   phil_online_grades has gained nothing: the hourly grader answers
--   eligible: 0, graded: 0. Every fix shipped this week, including a real
--   routing improvement, is currently unfalsifiable.
--
--   Nothing is broken. Two individually correct policies compose into zero
--   measurement:
--     - 20260731180000_probe_idle_gate.sql made the prod-truth probe skip its
--       paid call with no real traffic. Correct: it ended a $170/month bill to
--       watch an idle product.
--     - 20260731110000_grader_cron.sql excluded the probe's one hardcoded
--       question from grading. Correct: grading one fixed synthetic string
--       measures the probe, not Phil.
--   Each is right. Together they leave the loop blind.
--
--   The third thing is a small rotating corpus of realistic org questions,
--   replayed WHEN SOMETHING SHIPS. Because the grader's exclusion is a single
--   question-string match that filters on neither org nor channel, those turns
--   are eligible with NO change to the grader. phil_grader_eligible_turns is
--   deliberately NOT touched here: it is the one place the worker and the
--   watchdog agree about what should have been graded, and a second definition
--   of "gradeable" is the failure that migration was written to prevent.
--
-- ============================================================================
-- WHY EVENT DRIVEN, AND WHAT IT COSTS. Read this before changing the cadence.
-- ============================================================================
-- The first draft of this cell ran DAILY and justified it with a per-turn cost
-- of $0.0378, measured from phil_llm_calls. That number was wrong for this
-- workload by an order of magnitude, and the way it was wrong is worth
-- recording, because it is the same shape of error the corpus exists to catch.
--
--   select count(*) from (
--     select correlation_id from public.phil_llm_calls
--     where function_name = 'phil-v3' group by 1 having count(*) = 1) x;
--
-- returns 1,111, and 1,041 of those are the prod-truth probe's ONE-SHOT
-- capability question. A single-call turn is a turn that never used a tool. The
-- corpus asks things like "which expenses this month have not been categorized
-- yet?", which drive the aware ReAct loop WITH tool calls. Grouped by
-- correlation_id, the multi-call population (5 or more calls, n = 6, measured
-- 2026-08-02) costs:
--
--   mean $0.3730   median $0.1591   max $1.2963
--
-- So the honest per-turn figure for THIS corpus is roughly ten times the one
-- the first draft used. At the old daily cadence and the 6-turn daily cap that
-- is $67/month typical and $233/month worst case, not the $8 to $27 that was
-- claimed. n = 6 is a small sample and the mean is dragged by one 42-call turn,
-- but the direction is not in doubt and the cheap fix is not to argue about the
-- sample.
--
-- The founder's requirement is ZERO COST AT ZERO USERS. A clock cannot meet it:
-- a daily job pays every day whether or not anything changed. So the cadence is
-- now the question the corpus actually answers, which is "did the fix we just
-- shipped work?" That question only arises when something ships.
--
--   EVENT PATH   whatever ships POSTs /functions/v1/phil-replay-corpus with the
--                x-replay-corpus-token header. This is the ONLY path.
--
-- THE ARITHMETIC, at the multi-call costs above:
--   a month with no deploys:  EXACTLY $0. Not "about zero", not "a few dollars".
--                             No cron exists, so no code runs and nothing can
--                             decide to spend.
--   a month with 4 deploys:   4 runs x 3 turns = 12 turns
--                             mean $4.48, worst case $15.56
--   absolute ceiling:         REPLAY_MONTHLY_TURN_CAP = 30 attempts / 30 days
--                             mean $11.19, worst case $38.89
-- The 30-day cap is what makes that a ceiling rather than an estimate. An
-- earlier version claimed a ceiling from the DAILY cap alone, and daily cap x 30
-- days is the $233 figure above, which is how a "$27 ceiling" was really $233.
--
-- A previous revision added a weekly floor for quiet weeks. It was removed on
-- 2026-08-03: see section 4. In short, it spent money exactly when there were no
-- users, which is the one condition the requirement is about.
--
-- ============================================================================
-- 1. Stop replay traffic from silently un-gating the paid probe
-- ============================================================================
-- THIS IS THE PART THAT WOULD HAVE BITTEN. phil_has_real_traffic excludes the
-- probe's own question and nothing else. Replay turns ask DIFFERENT questions,
-- which is the entire point, so without this change every replay turn would read
-- as "a real user is here" for the following hour and flip prod-truth-probe from
-- IDLE back to ACTIVE. At the probe's */10 cadence that is roughly six extra
-- paid probes per replay turn, about $0.28 a day, some $8 a month, spent to
-- monitor traffic we generated ourselves. Shipping replay without this line
-- would have quietly restored a bill the 7/31 cell had just removed.
--
-- The predicate is narrowed, never widened. channel is NOT NULL with default
-- 'web' (introspected 2026-08-02), so `<> 'replay'` cannot swallow a NULL row,
-- and all 750 rows on prod today carry 'web'. This therefore changes the
-- function's answer for exactly zero existing rows: it is a provable no-op until
-- the replay path is switched on, which is the only safe way to edit a predicate
-- a live cost gate depends on.
--
-- phil_has_real_traffic has exactly one consumer, the prod-truth-probe cron job
-- (verified: a repo-wide grep finds only 20260731180000, and cron.job holds one
-- matching command). Signature, volatility, security and grants are unchanged.
create or replace function public.phil_has_real_traffic(
  p_within interval default interval '1 hour'
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select exists (
    select 1 from public.phil_turns t
    where t.created_at > now() - p_within
      -- The prod-truth-probe capability question, every ten minutes forever.
      and t.question not like 'In one sentence, what would you help our team with today?%'
      -- Synthetic replay traffic. We generated it; it is not evidence of a user.
      and t.channel <> 'replay'
  );
$fn$;

revoke all on function public.phil_has_real_traffic(interval) from public, anon, authenticated;

comment on function public.phil_has_real_traffic(interval) is
  'True when a HUMAN turn happened recently. Excludes both the prod-truth probe question and channel = replay, so neither synthetic source can convince the probe that the product is busy.';

-- ============================================================================
-- 2. The spend ledger
-- ============================================================================
-- WHY A LEDGER AND NOT A COUNT OF phil_turns. The first draft derived "how much
-- has replay spent today" from a COUNT of persisted phil_turns rows. That counts
-- SUCCESSES, and every path in this system where money is spent but no row lands
-- leaves such a counter at zero:
--
--   - recordTurn (phil-v3/lib/turnSink.ts) is fail-soft BY CONTRACT. It logs an
--     insert error and returns void. The turn was billed; the row is gone.
--   - PhilCore.turn can throw after the provider call has already been paid for.
--
-- Both halves of the old design read that same count, so both were blind in the
-- same way and neither could catch the other. A cron mistakenly rescheduled
-- hourly, combined with a failing insert, would have billed 72 turns a day
-- against an advertised hard ceiling of 6.
--
-- So the ledger row is written BEFORE the model call, and the write is FAIL
-- CLOSED: if the ledger insert errors, the turn does not run. The counter can
-- now only over-count (an attempt that turned out to be free), never under-count,
-- which is the only safe direction for a spend control.
--
-- outcome is filled in AFTER the turn and is the honest record of what happened:
--   'persisted'  a gradeable phil_turns row was read back by primary key
--   'unverified' the turn ran, the sink was called, and no row could be read
--   'failed'     the turn threw before or during the model call
create table if not exists public.phil_replay_attempts (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default timezone('utc', now()),
  -- Row contract (docs/engineering/DATA_CONTRACT.md), enforced by
  -- `npm run migrations:verify`. This table shipped without the three columns
  -- below, which failed the gate on a clean release tree and blocked every cell
  -- whose diff touched supabase/migrations/. Added here rather than allowlisted:
  -- the table is tenant-scoped by nonprofit_id and RLS is on, so it is exactly
  -- the shape the contract exists for.
  --
  -- tenant_id mirrors the house pattern introspected from grant_approval_events:
  -- generated always as (nonprofit_id) stored, so it can never drift from the
  -- column it derives from and needs no trigger to stay true.
  updated_at     timestamptz not null default timezone('utc', now()),
  deleted_at     timestamptz null,
  run_index      bigint not null,
  question_id    text not null,
  correlation_id text not null,
  nonprofit_id   text not null,
  tenant_id      text generated always as (nonprofit_id) stored,
  outcome        text null,
  turn_id        uuid null,
  detail         text null,
  constraint phil_replay_attempts_outcome_check
    check (outcome is null or outcome in ('persisted', 'unverified', 'failed'))
);

comment on table public.phil_replay_attempts is
  'One row per replay turn ATTEMPTED, written before the paid model call. The spend control counts these, never persisted phil_turns rows, because the turn sink is fail-soft and a swallowed insert error would otherwise reset the counter to zero.';

create index if not exists phil_replay_attempts_created_at_idx
  on public.phil_replay_attempts (created_at desc);

create unique index if not exists phil_replay_attempts_correlation_id_key
  on public.phil_replay_attempts (correlation_id);

-- Service-role only. RLS on with zero policies is the same posture phil_turns
-- takes: the browser roles have no business reading or writing a spend ledger.
alter table public.phil_replay_attempts enable row level security;
revoke all on table public.phil_replay_attempts from public, anon, authenticated;
grant select, insert, update on table public.phil_replay_attempts to service_role;

-- ============================================================================
-- 3. The free half of the spend gate
-- ============================================================================
-- Every replay turn is a paid model call, so the cheapest possible "no" is worth
-- having. The edge function re-decides in lib/gate.ts from the same counts
-- (asserted by tests/phil-replay-corpus.test.ts); this exists so that on a normal
-- day, when the answer is no, the HTTP request is never made at all.
--
-- ONE definition of the counts, in SQL, read by BOTH the cron gate below and the
-- edge function. This is the discipline 20260731110000 applied to
-- `phil_grader_eligible_turns`: if the cron and the worker disagree about how
-- much has been spent, one of them bills money the other thinks it refused, and
-- neither log explains it.
--
-- The edge function reads these through `.rpc()` rather than reproducing the
-- predicates as PostgREST filters, and that is not only about duplication. The
-- probe question contains a COMMA, and PostgREST parses an unquoted comma inside
-- a filter value as an argument separator, so `.not('question','like', ...)`
-- would have been a malformed filter. It would have failed closed (the count
-- read errors, the run aborts), so the symptom would have been a replay corpus
-- that never produced a single turn, silently, for the same reason the loop was
-- already producing nothing.
--
-- BOTH spend sources are returned, not one. The edge gate takes the WORSE of
-- replay_attempts_24h and replay_turns_24h, so a failure in either write path
-- cannot open the gate. That is what makes the two layers independent rather
-- than two readers of one blind spot.
drop function if exists public.phil_replay_traffic_counts();

create or replace function public.phil_replay_traffic_counts()
returns table (
  human_turns         integer,
  replay_turns_24h    integer,
  replay_attempts_24h integer,
  replay_attempts_30d integer,
  next_run_index      bigint
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select
    (
      select count(*)::integer from public.phil_turns t
      where t.created_at > now() - interval '24 hours'
        and t.question not like 'In one sentence, what would you help our team with today?%'
        and t.channel <> 'replay'
    ) as human_turns,
    (
      select count(*)::integer from public.phil_turns t
      where t.created_at > now() - interval '24 hours'
        and t.channel = 'replay'
    ) as replay_turns_24h,
    (
      select count(*)::integer from public.phil_replay_attempts a
      where a.created_at > now() - interval '24 hours'
    ) as replay_attempts_24h,
    (
      select count(*)::integer from public.phil_replay_attempts a
      where a.created_at > now() - interval '30 days'
    ) as replay_attempts_30d,
    -- The rotation cursor. Whole days since the epoch was the first draft, and it
    -- repeats the same three questions when two runs land on one day, which is
    -- normal once the cadence is event driven. A monotonic counter cannot.
    (
      select coalesce(max(a.run_index), -1) + 1 from public.phil_replay_attempts a
    ) as next_run_index;
$fn$;

revoke all on function public.phil_replay_traffic_counts() from public, anon, authenticated;
grant execute on function public.phil_replay_traffic_counts() to service_role;

comment on function public.phil_replay_traffic_counts() is
  'Trailing-window counts for the replay spend gate: human turns, persisted replay turns, replay ATTEMPTS at 24h and 30d, the next rotation index. The single source the phil-replay-corpus function reads; there is no cron gate, because there is no cron.';

-- phil_replay_is_due() DELIBERATELY DOES NOT EXIST.
--
-- It was the free SQL half of the spend gate, and its only caller was the weekly
-- cron removed in section 4. With no clock there is nothing for it to gate: the
-- edge function decides from public.phil_replay_traffic_counts() directly, and
-- takes the worse of the two spend sources while doing it.
--
-- Dropped rather than left in place. An unused SECURITY DEFINER function is a
-- standing surface that every future security audit has to re-examine and
-- re-clear, and a predicate named "is_due" with no schedule behind it invites a
-- reader to assume a cadence exists. Both are the shape of problem this codebase
-- keeps paying for: an artifact asserting something the running system does not
-- do. The drop is idempotent and safe whether or not any environment ever had it.
drop function if exists public.phil_replay_is_due();

-- ============================================================================
-- 4. NO SCHEDULE. There is no clock, by decision.
-- ============================================================================
-- An earlier draft of this file scheduled a WEEKLY drift floor. Dishant removed
-- it on 2026-08-03, and the reasoning is worth keeping because the floor sounded
-- prudent and was the one thing that broke the requirement.
--
-- The requirement is ZERO COST AT ZERO USERS, stated plainly and repeatedly.
-- The floor fired when `floor_due` was true, i.e. when no replay had run in
-- seven days, which is exactly the state of a product nobody is using. So the
-- floor spent money PRECISELY in the condition the requirement is about, and
-- fell silent as soon as adoption made it affordable. It had the sign backwards.
-- Roughly $4.85 a month, which is small, and small recurring spend that nobody
-- decided to incur is how the $170/month probe bill accumulated in the first
-- place.
--
-- WHAT REPLACES IT: nothing. The corpus is now purely event driven. A deploy
-- step POSTs /functions/v1/phil-replay-corpus with the x-replay-corpus-token
-- header, and that is the only path. The question the corpus answers is "did the
-- thing we just shipped work", which only arises when something ships. On a day
-- with no deploy the cost is not "small". It is zero, and it is zero because no
-- code runs, not because a predicate returned false.
--
-- WHAT THIS COSTS US, honestly: drift that appears without a deploy goes
-- unmeasured until the next one. A model provider changing behaviour under a
-- pinned version is the real example. That is a genuine gap and it is accepted
-- deliberately rather than papered over; the grader watchdog and the prod-truth
-- probe still run, and both are free.
--
-- The event path was never the floor's dependent, so nothing else changes:
-- authorization is still the x-replay-corpus-token header, checked
-- constant-time and fail-closed when unset (SEC-07), and the function still
-- returns skipped: 'disabled' until a human sets PHIL_REPLAY_CORPUS_ENABLED,
-- PHIL_REPLAY_NONPROFIT_ID and PHIL_REPLAY_USER_ID. The daily and 30-day
-- attempt caps still bound the event path.
--
-- The unschedule below is DEFENSIVE, not decorative. This migration was verified
-- unapplied on prod when the floor was removed (phil_replay_attempts,
-- phil_replay_is_due and the cron job were all absent), but several agents and
-- humans work this repo at once and an earlier revision may have been applied
-- somewhere else. Removing a job that does not exist is a no-op; leaving a
-- weekly paid job behind because we assumed it was never installed is not.
do $do$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'phil-replay-corpus') then
    perform cron.unschedule('phil-replay-corpus');
    raise notice 'Removed the phil-replay-corpus weekly floor. The corpus is event driven only.';
  end if;
end;
$do$;
