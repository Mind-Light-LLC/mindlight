-- 20260805100000_bound_anonymous_write_surfaces.sql
-- SECURITY: put an abuse bound on the seven remaining table INSERT surfaces an
-- anonymous caller holding nothing but the publishable key can actually reach.
--
-- PROPOSED. NOT APPLIED.
--
-- This is the guest RSVP work (20260803052000_bound_guest_rsvp_abuse.sql)
-- finished. That migration bounded public.rsvp_as_guest, which is an RPC. It
-- named the shape of the problem correctly and closed exactly one instance of
-- it. The same question was never asked of the tables PostgREST lets anon write
-- to DIRECTLY, without an RPC in the way, and the answer is that none of them
-- had any bound at all.
--
-- Nothing here changes WHO may write. Every one of these surfaces is
-- intentionally public and stays exactly as public after this migration. No
-- policy is created, altered or dropped, no grant moves, and no caller check is
-- added. The axis is how OFTEN, which is the axis
-- 20260803052000 established is a separate question from authorization and
-- which an "intentionally public" classification has never answered.
--
-- ---------------------------------------------------------------------------
-- THE EXPOSURE, INTROSPECTED LIVE 2026-08-04 BEFORE THIS FILE WAS WRITTEN
--
-- Derived from pg_policies on prod (project zdcbqrqriawuutsbambd), not from the
-- repo, per .claude/rules/security-truth.md. The question asked was not "which
-- policies name anon" (328 do) but "which INSERT or ALL policy could anon
-- actually SATISFY", which means the predicate must not resolve through
-- auth.uid(), auth.jwt(), auth.role() or a membership helper. 54 policies
-- survived that filter; 47 of them resolve to false for an anonymous caller
-- because their predicate calls _internal.is_member_of_tenant,
-- _internal.is_platform_admin, user_has_capability,
-- can_manage_nonprofit_team_role or can_manage_nonprofit_team_member, and each
-- of those five was introspected rather than assumed (the composition rule):
-- the three public.* ones open with `if auth.uid() is null then return false`
-- and are additionally not anon-executable at all, and both _internal ones
-- resolve through auth.uid(). Eleven more are literal `false` denials.
--
-- That leaves SEVEN tables an anonymous caller can genuinely insert into:
--
--   table                  predicate anon satisfies              rows today
--   ---------------------  ------------------------------------  ----------
--   waitlist_signups       email shape + length checks                    0
--   contact_submissions    (email IS NOT NULL) OR (message ...)           0
--   onboarding_leads       (email IS NOT NULL)                            0
--   ai_nonprofit_feedback  (nonprofit_id IS NOT NULL)                     0
--   event_waitlist         (event_id IS NOT NULL) AND (email ...)         0
--   form_responses         form is active AND allow_anonymous             0
--   analytics_events       profile_id IS NULL AND name <= 200 chars     771
--
-- None of the seven carried a rate, throttle, cooldown or per-caller limit of
-- any kind. The only trigger on any of them is onboarding_leads_updated_at,
-- which stamps updated_at. Verified by pg_trigger, not inferred.
--
-- Reachable outcome, and it differs per table, which is why the numbers below
-- differ per table:
--
--   * Three of them (waitlist_signups, contact_submissions, onboarding_leads)
--     are Mind Light's own inbound funnels. Flooding them buries real leads in
--     fabricated ones. The damage is to the operator, not to a customer.
--   * Three of them (ai_nonprofit_feedback, event_waitlist, form_responses)
--     write attacker-chosen email addresses and names into a CUSTOMER's
--     workspace. This is the same harm class 20260803052000 was written for:
--     the guest list is the product surface that gets poisoned, and the email
--     column is the one an organizer will later mail.
--   * analytics_events is the odd one. It carries no PII and nobody reads a
--     single row of it, but it is the one surface with no bound and no natural
--     ceiling, so it is a storage and signal-quality vector rather than a
--     privacy one.
--
-- WHAT THE DOC SAID, AND WHY IT DID NOT SEE THIS. docs/security/BOT_PROTECTION.md
-- listed four anonymous surfaces, all four of them ENDPOINTS: three Edge
-- functions plus one RPC. That framing is what hid these seven. A table that
-- anon can insert into through PostgREST has no endpoint anyone wrote, so a
-- survey that enumerates endpoints cannot see it, however carefully it is done.
-- The doc is corrected in the same change as this migration.
--
-- ---------------------------------------------------------------------------
-- REUSING THE HOUSE LIMITER, AND THE ONE DUPLICATION THAT IS DELIBERATE
--
-- public.check_and_increment_rate_limit(text, text, integer, integer) is the
-- mechanism every rate-limited surface in this system already uses, Edge and
-- database alike. Verified live before deciding: prosecdef true, search_path '',
-- owner postgres, anon and authenticated EXECUTE false, service_role and
-- postgres EXECUTE true, backing table public.api_rate_limits with
-- PRIMARY KEY (identifier, endpoint, window_start) and 46 endpoint labels in
-- production use. None of the seven labels introduced below collides with any
-- of those 46; that was checked against the live table rather than assumed.
--
-- No second limiter is created here, for the reason 20260803052000 gave: two
-- limiters that disagree would be worse than one.
--
-- What IS duplicated is the thin fail-direction wrapper. public.rsvp_guest_rate_ok
-- already exists on prod and is byte-identical in behaviour to
-- public.anon_write_rate_ok below. That duplication is deliberate and it is the
-- lesser of two evils, stated rather than hidden:
--
--   * Reusing a function named rsvp_guest_rate_ok from a contact-form trigger
--     would mislead every future reader about what that function is for.
--   * Renaming it, or re-pointing it at a generic implementation, means
--     CREATE OR REPLACE on a function in the live guest RSVP path for a naming
--     win. That is a real risk on a customer-facing surface in exchange for
--     nothing behavioural.
--
-- They cannot drift about COUNTS, because both delegate to the same underlying
-- limiter and neither holds any counting logic. The only thing duplicated is the
-- fail direction, and it must stay identical in both. If a third caller ever
-- appears, collapse them; two is the point at which the collapse is not worth
-- the risk to a live path.
--
-- ---------------------------------------------------------------------------
-- WHAT IS RATIONED, AND WHY THE TEST IS SHAPED AS AN EXEMPTION LIST
--
-- The trigger rations BY DEFAULT and exempts two named cases. That direction is
-- the point: an unforeseen caller shape gets bounded rather than waved through,
-- which is the opposite of the mistake that produced these rules.
--
--   NOT RATIONED, case 1: auth.role() = 'service_role'.
--       Edge functions already carry their own per-IP limit through
--       _shared/domainRouter.ts. Double-rationing a server-side writer would
--       make an Edge outage look like abuse.
--
--   NOT RATIONED, case 2: session_user <> 'authenticator'.
--       That is every session which did not arrive through PostgREST: a direct
--       psql connection, a migration, the SQL editor, pg_cron. Verified live:
--       `authenticator` is the only login role PostgREST uses (rolcanlogin true,
--       rolbypassrls false), and this session's own session_user reads
--       `postgres`. An operator is not the threat model and must never be locked
--       out of their own database by an abuse control.
--
--   RATIONED: everything else, which is exactly PostgREST traffic that is not
--       service_role. anon is the surface this migration is about.
--       authenticated is rationed TOO, deliberately: scoping to anon alone would
--       leave a one-line bypass, because signup on this platform is free, so an
--       attacker would simply create an account and step around the bound
--       instead of having to beat it. The numbers below are sized so a real
--       authenticated user never notices.
--
-- WHY session_user AND NOT auth.role() ALONE, which is the subtle half.
-- auth.role() reads a GUC, and a PostgREST request that somehow carried no role
-- claim would read NULL. Keying only on `auth.role() in ('anon','authenticated')`
-- would then pass that request straight through, and the bound would be absent
-- exactly in the case nobody anticipated. session_user cannot be null, cannot be
-- set by a client, and is not changed by SECURITY DEFINER (that changes
-- current_user only), so it answers "did this come through PostgREST" with no
-- dependence on claims at all. The two tests together mean a missing claim
-- fails toward rationing.
--
-- WHAT auth.role() IS, EXACTLY, because part of the scoping rests on it and
-- .claude/rules/security-truth.md says a cited layer is part of the claim.
-- Introspected live: it reads the GUC request.jwt.claim.role, falling back to
-- request.jwt.claims ->> 'role'. PostgREST sets that GUC from the JWT it has
-- already verified, so a caller cannot forge it; the same GUC is what auth.uid()
-- reads and what every RLS policy in this database already trusts. A SECURITY
-- DEFINER function still sees it, because a GUC is transaction state and not a
-- privilege. What it does NOT do is tell a human from a script, and nothing in
-- this migration claims otherwise.
--
-- ---------------------------------------------------------------------------
-- WHAT IDENTITY THIS LIMITS ON
--
-- The same hard constraint as 20260803052000, and no choice escapes it:
-- PostgREST hands the database no client IP, and there is no authenticated
-- caller, so the only identities available are the row's own columns and every
-- one of them is attacker-controlled. Three key shapes, each bounding a harm the
-- others structurally cannot see:
--
--   1. TABLE-WIDE, burst and sustained. The only key that caps a flood when the
--      attacker varies every column. It is also the denial-of-service risk, and
--      that is accepted on exactly the grounds 20260803052000 set out: it is
--      self-healing on a floored fixed window, it must be sustained to keep
--      anything suppressed, the alternative is not "no denial of service" but an
--      unbounded flood that leaves forged PII behind after it stops, and the
--      numbers are sized so that reaching the cap is itself evidence of attack.
--   2. PER SCOPE (nonprofit, event, form), sustained. Bounds the harm to one
--      customer's surface rather than to the platform, so a flood aimed at one
--      organization cannot silence the table for everybody.
--   3. PER EMAIL, sustained. Bounds using a public form to sign ONE real person
--      up repeatedly, which neither of the other keys can see. Here the attacker
--      does not control the key, because the victim's address is the point of
--      the attack, so this one genuinely binds.
--
-- Keys 2 and 3 are skipped when the column is null, so a form response with no
-- respondent_email is charged against keys 1 and 2 only. A skipped key is not a
-- pass; the table-wide key is always charged.
--
-- ---------------------------------------------------------------------------
-- FAIL DIRECTION: OPEN ON A LIMITER FAULT, CLOSED ON A LIMITER DENIAL
--
-- Carried verbatim in intent from 20260803052000, because two callers of one
-- limiter disagreeing about what its failure means would be its own bug.
--
--   A DENIAL is an answer. allowed = false means the limiter did its job. It is
--   honored strictly and the INSERT is refused. A limit that can be talked past
--   is decorative, and this repository has already deleted one unenforced
--   control (reCAPTCHA, cec9a27e) precisely because a control that looks present
--   and enforces nothing is worse than none.
--
--   A FAULT is not an answer. The limiter raising tells us nothing about whether
--   this caller is abusive. Failing closed on a fault would take a customer's
--   RSVP form, waitlist and contact form down at once because api_rate_limits
--   was locked. That is a self-inflicted outage traded against an abuse that is
--   bounded and reversible. So: proceed with the write.
--
--   FAILING OPEN SILENTLY IS THE ACTUAL DANGER and it is handled. The fault path
--   raises WARNING with the SQLSTATE, the message and the key that faulted, so a
--   limiter that has quietly stopped limiting shows up in the Postgres log
--   instead of looking like a system with no abuse.
--
-- The fail-open lives in ONE function, public.anon_write_rate_ok, and the role
-- scoping lives in ONE function, public.tg_bound_anon_insert. Seven copies of a
-- guard is seven chances for one of them to be one verb too narrow, which is the
-- 2026-07-31 finding that produced these rules in the first place.
--
-- ---------------------------------------------------------------------------
-- THE NUMBERS, AND WHAT THEY WERE SIZED AGAINST
--
-- Six of the seven tables hold ZERO rows. analytics_events holds 771 rows across
-- its entire lifetime and its busiest day ever was 218. So every number below is
-- at minimum an order of magnitude above anything this system has ever done, and
-- the sizing question is not "will this throttle today" but "what is the largest
-- legitimate shape this table could ever take".
--
--   waitlist_signups     60/60s, 600/hr, 5 per address/hr
--       600 an hour is a launch-day marketing spike ten times over. The
--       per-address 5 is generous for a real person, who scores 1.
--   contact_submissions  30/60s, 300/hr, 5 per address/hr
--       A contact form taking 300 messages an hour is not a contact form.
--   onboarding_leads     30/60s, 300/hr, 5 per address/hr
--       Sized as contact_submissions. Note that the concierge onboarding flow
--       writes here too; it writes one row per human completing a form.
--   ai_nonprofit_feedback 30/60s, 300/hr, 60 per org/hr, 5 per address/hr
--       The org key is what stops one customer's feedback inbox being buried
--       while everyone else's stays usable.
--   event_waitlist       60/60s, 600/hr, 300 per event/hr, 10 per address/hr
--       Sized against the same must-not-break scenario 20260803052000 used: a
--       genuine event where 200 people act within one hour. 300 per event is
--       1.5x that, and the table-wide 600 is 3x it.
--   form_responses       60/60s, 600/hr, 300 per form/hr, 20 per address/hr
--       Same shape as event_waitlist. The per-address 20 is looser because one
--       person legitimately answering several of an organization's forms in an
--       hour is a normal onboarding session.
--   analytics_events     600/60s, 6000/hr, no scope key, no email key
--       6000 an hour is 144,000 a day against a busiest-day-ever of 218, so
--       roughly 660x. Deliberately absurd: this table is fire-and-forget
--       telemetry, a denial here is silently lost signal rather than a message
--       a user sees, and the only thing worth bounding is a caller writing
--       millions of rows. It has no email or scope column to key on.
--
-- COULD THIS LOCK OUT A LEGITIMATE FLOW? Checked path by path:
--   * One person joining the waitlist: 1 against 60, 1 against 600, 1 against 5.
--   * One person RSVPing, submitting a form, or leaving feedback: the same.
--   * A signed-in staff member entering data: rationed, and nowhere near any cap.
--   * An Edge function writing as service_role: not rationed at all.
--   * A migration, backfill or pg_cron job running as postgres: not rationed.
--   * A duplicate submission to event_waitlist: the UNIQUE (event_id, email)
--     index raises, the transaction aborts, and the increment rolls back with
--     it, so a double-tap costs nothing. Verified: that index is live.
--   * A duplicate submission to the other six: there is no unique index, so the
--     row is created and IS charged. Stated rather than glossed. It costs 1 of
--     30 or 60.
--
-- ---------------------------------------------------------------------------
-- WHAT THE COUNTERS COUNT
--
-- The trigger is BEFORE INSERT FOR EACH ROW, so it charges per ROW rather than
-- per statement, which is correct: a row is what persists and a row is the harm.
-- A denial raises, the transaction aborts, and because the limiter's increment
-- is part of that same transaction it rolls back too. The counters therefore
-- count COMMITTED rows, not attempts. Every refusal, constraint violation and
-- RLS rejection costs the caller nothing and costs the table nothing.
--
-- ---------------------------------------------------------------------------
-- WHY THIS IS SAFE
--
--   * No policy, grant, column, index or constraint is created, altered or
--     dropped. No DML. The only DDL is two new functions and seven triggers.
--   * No existing function is replaced. 20260803052000's rsvp_as_guest and
--     rsvp_guest_rate_ok are not touched.
--   * Six of the seven tables hold zero rows, so there is no production data for
--     this to disturb, and the seventh holds telemetry nobody reads.
--   * Both new functions are revoked from public, anon and authenticated. New
--     functions get EXECUTE for PUBLIC by default, so this is not optional. A
--     trigger function does not need EXECUTE for the writing role: PostgreSQL
--     checks that privilege at CREATE TRIGGER time, not at fire time.
--   * POSTURE: SEC-02 does not move, and that is deliberate rather than a miss.
--     Its detector counts SECURITY DEFINER functions in public that anon OR
--     authenticated may EXECUTE and whose body names no helper from AUTH_HELPERS.
--     public.tg_bound_anon_insert is SECURITY DEFINER but is revoked from both
--     roles, so it is not reachable and not counted. public.anon_write_rate_ok
--     is SECURITY INVOKER, which the detector does not look at. The live count
--     stays at 26. SEC-01 (6) and SEC-06 (18) are untouched, since no policy and
--     no table grant changes here. A rate limit is not an authorization check
--     and must not be allowed to look like one on a ratchet.
--
-- ---------------------------------------------------------------------------
-- RESIDUALS, named so the next reader does not rediscover them
--
--   1. REQUEST VOLUME IS STILL UNBOUNDED. These limits ration committed rows,
--      not calls. An attacker can hammer PostgREST with rows that violate a
--      policy or a constraint forever and never touch a counter. That is a CPU
--      and log concern, not a PII one, and the correct place for it is a per-IP
--      limit at the CDN or WAF. See docs/security/BOT_PROTECTION.md for what
--      that would take and what it would cost.
--   2. NO EMAIL CONFIRMATION on any of these surfaces. Addresses entered here
--      are unverified, so a bounded number of plausible fakes can still land.
--      Confirmation is the durable fix and it is a product change per surface,
--      not a migration.
--   3. THE BOUND IS PER PLATFORM, NOT PER ADVERSARY. A distributed attacker
--      gains nothing from distributing, because none of these keys is the client
--      IP; but neither is any of them the attacker. This bounds total damage per
--      window, which is the right shape when the key is attacker-controlled.
--   4. api_rate_limits HAS NO RETENTION. 41,571 rows and no cron prunes it. This
--      adds at most 4 rows per committed write. Negligible next to the existing
--      46 endpoints, but the table grows without bound and that predates and
--      outlives this change.
--   5. THE TABLE-WIDE KEY IS A DENIAL-OF-SERVICE SURFACE. Accepted, with the
--      four grounds set out above. It is bigger here than in 20260803052000
--      because the key is the whole table rather than one event. That is why
--      every table-wide number is sized as an absurdity rather than as a snug
--      fit, and why the per-scope key exists at all.
--   6. THE ROLE TEST DEPENDS ON THE NAME `authenticator`, AND THAT DEPENDENCY
--      FAILS OPEN. If Supabase ever changed the login role PostgREST connects
--      as, `session_user <> 'authenticator'` would become true for every browser
--      request and every bound here would silently stop applying. Nothing would
--      error and no counter would move; it would simply look like a system with
--      no abuse, which is the exact failure shape .claude/rules/security-truth.md
--      was written about. It is named here rather than engineered around because
--      the alternative tests are worse: current_user is the owner inside a
--      definer, and auth.role() is the claim-dependent path this check exists to
--      backstop. The cheap detection is POST-APPLY step 4: if a real submission
--      through the browser leaves no counter in api_rate_limits, this is why.
--      Re-run that check after any Supabase platform upgrade.
--
-- ---------------------------------------------------------------------------
-- VERIFIED ON THE LIVE DATABASE, 2026-08-04, BEFORE WRITING
--   1. 54 INSERT/ALL policies survive the "anon could satisfy" filter; 47 gate
--      through a membership helper and 11 are literal false, leaving the seven
--      tables above. Each of the five helpers was introspected by
--      pg_get_functiondef and each resolves false for a null auth.uid().
--   2. Row counts: all seven, as tabulated above. nonprofit_forms holds 0 rows,
--      so form_responses is presently unreachable in practice; its policy is
--      live and will become reachable the moment a form is published.
--   3. pg_trigger: no trigger on any of the seven except
--      onboarding_leads_updated_at.
--   4. check_and_increment_rate_limit: signature (text,text,integer,integer)
--      returning TABLE(allowed, remaining, reset_at); anon and authenticated
--      EXECUTE false; service_role and postgres EXECUTE true.
--   5. api_rate_limits: 46 endpoint labels live, none matching any of the seven
--      introduced here.
--   6. auth.role() and auth.uid() both read request.jwt.claim* GUCs, definitions
--      as quoted above.
--   7. event_waitlist carries UNIQUE (event_id, email). The other six carry only
--      a primary key on id.
--   8. form_responses INSERT is already narrowed on prod to active forms with
--      allow_anonymous = true, matching 20260803193100_form_responses_insert_guard.
--      That guard is LIVE; it is an authorization fix and it does not bound rate.
--   9. pg_roles: `authenticator` exists, is the only PostgREST login role
--      (rolcanlogin true, rolbypassrls false), and `anon`, `authenticated` and
--      `service_role` are all nologin roles reached by SET ROLE from it. A
--      direct psql session reports session_user = postgres, current_user =
--      postgres, auth.role() = null. That is the pair the role test rests on.
--
-- ---------------------------------------------------------------------------
-- PROVED BEFORE COMMIT, ON A THROWAWAY LOCAL POSTGRES
--
-- Prod was read-only for this cell, so every behavioural claim above was run
-- against a scratch database seeded with the live definitions of
-- check_and_increment_rate_limit and auth.role(), the live column lists of all
-- seven tables, the live UNIQUE (event_id, email) index, and the real role graph
-- (authenticator holding anon / authenticated / service_role). Writes were made
-- on an `authenticator` connection with SET ROLE, which is what PostgREST is;
-- counters were read on a separate postgres connection, because authenticator
-- cannot read api_rate_limits, and that is itself part of the design.
--
-- What that run established, one line per claim this file makes:
--   * An anon insert is charged on every applicable key.        (3 counters at 1)
--   * service_role is not charged at all.                       (0 counters)
--   * A postgres / non-PostgREST session is not charged at all. (0 counters)
--   * A PostgREST request carrying NO role claim IS charged.    (the belt holds)
--   * An authenticated caller is charged.        (the free-account bypass is shut)
--   * The per-address key binds exactly at its cap.        (5 allowed, 3 denied)
--   * A DENIED insert leaves no counter behind.  (counter 5, rows written 5, so
--     the increment really does roll back with the aborted transaction)
--   * A duplicate event_waitlist row costs nothing. (unique_violation, counters
--     unchanged at 1)
--   * A null email or null scope column skips that key and raises nothing.
--   * Removing the limiter FAILS OPEN: the row is written and three WARNINGs
--     appear, each naming the endpoint and SQLSTATE 42883.
--   * Neither new function is executable by anon or authenticated, and the
--     SEC-02 population on the scratch database is empty.
--
-- This is a fixture, not production. It proves the code compiles and behaves; it
-- does not prove anything about prod, which is what the POST-APPLY section below
-- is for. Both are needed and neither substitutes for the other.
-- ---------------------------------------------------------------------------

begin;

-- A. The bound, in one place.
--
-- SECURITY INVOKER on purpose. It is called only from tg_bound_anon_insert,
-- which is a definer owned by postgres, so this already runs as postgres and
-- holds EXECUTE on the limiter. A definer here would add privilege for no
-- reason. Revoked from the browser roles below so it is not a new anonymous
-- surface, and so it stays outside the SEC-02 population by construction.
--
-- Returns TRUE when the caller may proceed. The fail-open lives here and
-- nowhere else. Behaviour is identical to public.rsvp_guest_rate_ok; see the
-- duplication note in the header.
create or replace function public.anon_write_rate_ok(
  p_ident text,
  p_endpoint text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_allowed boolean;
begin
  select l.allowed
    into v_allowed
    from public.check_and_increment_rate_limit(
           p_ident, p_endpoint, p_max, p_window_seconds
         ) as l;

  -- A limiter that returned no row did not answer, which is a fault, not a
  -- denial. Same direction as the exception handler below.
  return coalesce(v_allowed, true);
exception
  when others then
    -- FAIL OPEN, LOUDLY. A fault in the abuse control must not take a public
    -- form down, and it must not be silent either.
    raise warning
      'anonymous write rate limiter unavailable (endpoint=%, sqlstate=%): %',
      p_endpoint, sqlstate, sqlerrm;
    return true;
end;
$$;

comment on function public.anon_write_rate_ok(text, text, integer, integer) is
  'Abuse bound for anonymous table writes. Wraps check_and_increment_rate_limit and returns true when the caller may proceed. Fails OPEN with a WARNING if the limiter itself errors, matching public.rsvp_guest_rate_ok and checkRateLimitDb in supabase/functions/_shared/security.ts; a limiter DENIAL is still honored. Not callable by anon or authenticated.';

revoke all on function public.anon_write_rate_ok(text, text, integer, integer)
  from public, anon, authenticated;

-- B. One trigger function for all seven tables.
--
-- SECURITY DEFINER because it must reach check_and_increment_rate_limit, which
-- the browser roles deliberately cannot call. Revoked from public, anon and
-- authenticated immediately below: a trigger function needs no EXECUTE grant
-- for the writing role, so revoking costs nothing and keeps this out of the
-- SEC-02 population.
--
-- Arguments, in order, so the numbers are readable at each CREATE TRIGGER
-- rather than buried here:
--   0 label            endpoint label prefix, e.g. 'WAITLIST-SIGNUP'
--   1 scope column     column naming the customer surface, or '' for none
--   2 email column     column holding the address, or '' for none
--   3 burst max        per 60s, table-wide
--   4 hour max         per 3600s, table-wide
--   5 scope hour max   per 3600s, per distinct scope value (ignored if no col)
--   6 email hour max   per 3600s, per distinct address   (ignored if no col)
create or replace function public.tg_bound_anon_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label      text    := tg_argv[0];
  v_scope_col  text    := nullif(tg_argv[1], '');
  v_email_col  text    := nullif(tg_argv[2], '');
  v_burst_max  integer := tg_argv[3]::integer;
  v_hour_max   integer := tg_argv[4]::integer;
  v_scope_max  integer := tg_argv[5]::integer;
  v_email_max  integer := tg_argv[6]::integer;
  v_role       text    := coalesce(auth.role(), '');
  v_row        jsonb;
  v_scope      text;
  v_email      text;
  v_table_key  text;
begin
  -- Ration by default; exempt two named cases. See the header, "WHAT IS
  -- RATIONED", for why the test is shaped this way round rather than as a list
  -- of roles to catch.
  --
  -- 1. Server-side writers already carry their own per-IP limit, at
  --    _shared/domainRouter.ts. Charging them twice would make an Edge outage
  --    look like abuse.
  if v_role = 'service_role' then
    return new;
  end if;
  -- 2. Anything that did not arrive through PostgREST: psql, a migration, the
  --    SQL editor, pg_cron. `authenticator` is the only login role PostgREST
  --    uses. session_user is not changed by SECURITY DEFINER and cannot be set
  --    by a client, so this holds without depending on any JWT claim, which is
  --    what makes a claimless request fail toward being rationed.
  if session_user <> 'authenticator' then
    return new;
  end if;

  v_table_key := 'table:' || tg_table_schema || '.' || tg_table_name;

  -- Burst, table-wide. Stops the hourly budget being drained in seconds, so a
  -- flood takes minutes and a real caller arriving mid-attack still meets
  -- windows that have cleared.
  if not public.anon_write_rate_ok(
       v_table_key, v_label || ':burst', v_burst_max, 60) then
    raise exception
      'Too many submissions are arriving right now. Please try again in a minute.'
      using errcode = 'check_violation';
  end if;

  -- Sustained, table-wide. The key that actually caps a flood.
  if not public.anon_write_rate_ok(
       v_table_key, v_label || ':hour', v_hour_max, 3600) then
    raise exception
      'This form has taken an unusual number of submissions in the past hour and is pausing new ones. Please try again later.'
      using errcode = 'check_violation';
  end if;

  v_row := to_jsonb(new);

  -- Sustained, per customer surface. Keeps a flood aimed at one organization,
  -- event or form from silencing the table for everyone else.
  if v_scope_col is not null then
    v_scope := nullif(btrim(v_row ->> v_scope_col), '');
    if v_scope is not null and not public.anon_write_rate_ok(
         'scope:' || v_scope, v_label || ':scope-hour', v_scope_max, 3600) then
      raise exception
        'This form has taken an unusual number of submissions in the past hour and is pausing new ones. Please try again later.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- Sustained, per address. Bounds signing one real person up repeatedly, which
  -- neither key above can see. A real submitter scores 1.
  if v_email_col is not null then
    v_email := nullif(lower(btrim(v_row ->> v_email_col)), '');
    if v_email is not null and not public.anon_write_rate_ok(
         'email:' || v_email, v_label || ':email-hour', v_email_max, 3600) then
      raise exception
        'This email address has submitted too many times recently. Please try again later.'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.tg_bound_anon_insert() is
  'BEFORE INSERT abuse bound for tables anon can write directly through PostgREST. Rations anon and authenticated only (service_role and a null role pass through), on up to four keys: table-wide burst and hour, per-scope hour, per-address hour. Charges committed rows, not attempts. Args: label, scope column, email column, burst max, hour max, scope hour max, email hour max. Drop the trigger to remove a bound; do not weaken this function for one table.';

revoke all on function public.tg_bound_anon_insert()
  from public, anon, authenticated;

-- C. The bounds themselves. Numbers are justified per table in the header.

-- Mind Light's own inbound funnels. Flooding these buries real leads.
drop trigger if exists trg_bound_anon_insert on public.waitlist_signups;
create trigger trg_bound_anon_insert
  before insert on public.waitlist_signups
  for each row execute function public.tg_bound_anon_insert(
    'WAITLIST-SIGNUP', '', 'email', '60', '600', '0', '5');

drop trigger if exists trg_bound_anon_insert on public.contact_submissions;
create trigger trg_bound_anon_insert
  before insert on public.contact_submissions
  for each row execute function public.tg_bound_anon_insert(
    'CONTACT-SUBMIT', '', 'email', '30', '300', '0', '5');

drop trigger if exists trg_bound_anon_insert on public.onboarding_leads;
create trigger trg_bound_anon_insert
  before insert on public.onboarding_leads
  for each row execute function public.tg_bound_anon_insert(
    'ONBOARDING-LEAD', '', 'email', '30', '300', '0', '5');

-- Customer workspace surfaces. These write attacker-chosen PII into a
-- nonprofit's own data, so each one also carries a per-customer key.
drop trigger if exists trg_bound_anon_insert on public.ai_nonprofit_feedback;
create trigger trg_bound_anon_insert
  before insert on public.ai_nonprofit_feedback
  for each row execute function public.tg_bound_anon_insert(
    'ORG-FEEDBACK', 'nonprofit_id', 'email', '30', '300', '60', '5');

drop trigger if exists trg_bound_anon_insert on public.event_waitlist;
create trigger trg_bound_anon_insert
  before insert on public.event_waitlist
  for each row execute function public.tg_bound_anon_insert(
    'EVENT-WAITLIST', 'event_id', 'email', '60', '600', '300', '10');

drop trigger if exists trg_bound_anon_insert on public.form_responses;
create trigger trg_bound_anon_insert
  before insert on public.form_responses
  for each row execute function public.tg_bound_anon_insert(
    'FORM-RESPONSE', 'form_id', 'respondent_email', '60', '600', '300', '20');

-- Telemetry. No PII and no scope column, so one table-wide key at a number that
-- cannot plausibly be reached by anything real.
drop trigger if exists trg_bound_anon_insert on public.analytics_events;
create trigger trg_bound_anon_insert
  before insert on public.analytics_events
  for each row execute function public.tg_bound_anon_insert(
    'ANALYTICS-EVENT', '', '', '600', '6000', '0', '0');

commit;

-- ---------------------------------------------------------------------------
-- POST-APPLY VERIFICATION (run all eight)
--
--   1. Reachability is unchanged. Every one of these surfaces is still public:
--        select tablename, policyname, cmd
--        from pg_policies
--        where schemaname = 'public'
--          and tablename in ('waitlist_signups','contact_submissions',
--            'onboarding_leads','ai_nonprofit_feedback','event_waitlist',
--            'form_responses','analytics_events')
--          and cmd in ('INSERT','ALL');
--      -> the same rows as before this migration. If a policy is missing, the
--         feature is broken, not secured.
--
--   2. The helpers are NOT new anonymous surfaces:
--        select has_function_privilege('anon',
--                 'public.anon_write_rate_ok(text,text,integer,integer)','EXECUTE') a1,
--               has_function_privilege('authenticated',
--                 'public.anon_write_rate_ok(text,text,integer,integer)','EXECUTE') a2,
--               has_function_privilege('anon',
--                 'public.tg_bound_anon_insert()','EXECUTE') a3,
--               has_function_privilege('authenticated',
--                 'public.tg_bound_anon_insert()','EXECUTE') a4;
--      -> false, false, false, false.
--
--   3. All seven triggers exist and are enabled:
--        select c.relname, t.tgname, t.tgenabled
--        from pg_trigger t join pg_class c on c.oid = t.tgrelid
--        where t.tgname = 'trg_bound_anon_insert' order by 1;
--      -> seven rows, tgenabled = 'O'.
--
--   4. HAPPY PATH, from the browser with the publishable key:
--        select public.anon_write_rate_ok is null;  -- (do not call it; it is revoked)
--      Instead submit the real homepage waitlist form once.
--      -> it succeeds, and:
--        select identifier, endpoint, request_count from public.api_rate_limits
--        where endpoint like 'WAITLIST-SIGNUP:%';
--      -> two rows at 1 (table-wide burst and hour) plus one email row at 1.
--
--   5. THE BOUND ACTUALLY BINDS. In a scratch transaction, insert 31 rows into
--      contact_submissions as anon with 31 distinct addresses inside 60s.
--      -> rows 1-30 succeed; row 31 raises "Too many submissions are arriving
--         right now." ROLL THIS BACK; it is a write test against a live table.
--
--   6. THE TWO EXEMPTIONS HOLD. Both halves, because each covers a case the
--      other does not:
--        a. Insert 100 analytics_events rows using the SERVICE key (PostgREST,
--           auth.role() = 'service_role').
--        b. Insert 100 analytics_events rows from psql on this connection
--           (session_user = postgres, no claims at all).
--      -> all 200 succeed and no ANALYTICS-EVENT counter moves at all. If a
--         counter moves after (a), Edge writes are being charged. If one moves
--         after (b), operators and pg_cron are being charged.
--
--   7. FAIL OPEN IS REAL. This is the easy one to skip and it is the whole basis
--      of the fail-direction argument. In a transaction that will be rolled back:
--        begin;
--          alter function public.check_and_increment_rate_limit(
--            text, text, integer, integer) rename to cair_tmp;
--          -- now submit the waitlist form as anon
--        rollback;
--      -> the insert SUCCEEDS and a WARNING appears naming the endpoint and
--         SQLSTATE. If it raises instead, the fail direction is inverted and a
--         limiter outage will take every public form down at once.
--
--   8. Posture did not move:
--        npm run security:posture
--      -> SEC-01 = 6, SEC-02 = 26, SEC-06 = 18, unchanged. Do NOT run
--         --update-baseline; this migration is not supposed to improve any of
--         the three, and a ratchet that moves here means something unintended
--         happened.
-- ---------------------------------------------------------------------------
