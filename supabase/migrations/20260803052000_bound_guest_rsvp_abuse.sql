-- 20260803052000_bound_guest_rsvp_abuse.sql
-- SECURITY: put an abuse bound on public.rsvp_as_guest, the one anonymous,
-- unauthenticated path that writes guest email, name and phone into
-- public.event_rsvps.
--
-- PROPOSED. NOT APPLIED.
--
-- This is NOT an authorization bug and this migration does not treat it as one.
-- Guest RSVP is anonymous BY DESIGN and correctly so: an invitee holding a
-- forwarded gala invitation has no account, and forcing signup is where that
-- funnel ends. `.claude/rules/security-truth.md` names guest RSVP explicitly as
-- a legitimate member of the "intentionally public" category. It stays public
-- after this change. Nothing here adds a caller check, and nothing here
-- narrows who may RSVP.
--
-- The finding is the other axis. A public-by-design endpoint that WRITES PII
-- had no bound on how often anyone could call it.
--
-- ---------------------------------------------------------------------------
-- THE HOLE
--
-- Introspected live 2026-08-03 immediately before this file was written
-- (project zdcbqrqriawuutsbambd), per .claude/rules/security-truth.md:
--
--   public.rsvp_as_guest(uuid, text, text, text)
--     prosecdef                                        = true
--     has_function_privilege('anon', ..., 'EXECUTE')   = true
--     proconfig                                        = {search_path=""}
--     owner                                            = postgres
--
--   pg_get_functiondef on the live function matches
--   supabase/migrations/20260730180100_guest_rsvp.sql byte for byte. It
--   contains no rate, throttle, cooldown, or per-caller limit of any kind.
--
-- The capacity check inside it is real, and it is not a substitute. It caps
-- rows per EVENT, not calls per caller, and it is skipped entirely when
-- max_capacity IS NULL. Four of the six live nonprofit_events rows have a NULL
-- max_capacity today, so for those the number of guest PII rows an anonymous
-- caller may create is not bounded by anything at all.
--
-- The endpoint is reached through PostgREST as an RPC, not through the Edge
-- router. So the per-IP limits the three comparable anonymous Edge surfaces
-- carry (24, 30 and 80 requests per 60s, via checkRateLimitDb in
-- supabase/functions/_shared/security.ts) do not apply to it. Not loosely, but
-- not at all: PostgREST never executes that TypeScript.
--
-- Reachable outcome: anyone holding the publishable key and a public event id
-- writes unlimited attacker-chosen email addresses, names and phone numbers
-- into a customer's attendee list. The customer's guest list is the product
-- surface that gets poisoned, and guest_email is the field an organizer will
-- later mail.
--
-- ---------------------------------------------------------------------------
-- WHY THIS WAS MISSED
--
-- Recorded plainly, because the classification was not careless and the same
-- blind spot will recur.
--
-- The 2026-07-31 survey classified guest RSVP as "intentionally public". That
-- judgment was CORRECT, and it remains correct after this migration. What the
-- classification silently carried was a second claim it never made and nobody
-- checked: that an intentionally public endpoint needs no bound. "Who may call
-- this" and "how often may they call it" are different questions, and the
-- allowlist entry only ever answered the first.
--
-- 20260730180100's own header is the proof that this was known and then lost:
--
--   "WHAT THIS DOES NOT DO. There is no email confirmation and no rate limit,
--    so a determined script can still enter plausible-looking RSVPs for a
--    public event. That is a real limitation and the reason the function
--    records `source` in metadata: the follow-on is a confirmation link plus a
--    per-IP limit at the edge, which needs infrastructure this migration
--    cannot provide."
--
-- The author named the gap accurately on 7/30. The 7/31 survey then looked at
-- the same function through an authorization lens, found the authorization
-- correct, and marked it resolved. An honest limitation written in a header is
-- not a tracked finding, and a survey scoped to one axis will clear a surface
-- that is broken on the other. That is the same shape as the composition rule
-- in .claude/rules/security-truth.md: two assessments each correct alone,
-- combining into a wrong conclusion.
--
-- The claim about needing edge infrastructure turned out to be false. The
-- bound is buildable in the database today, and this migration builds it.
--
-- ---------------------------------------------------------------------------
-- REUSING THE HOUSE LIMITER RATHER THAN INVENTING A SECOND ONE
--
-- public.check_and_increment_rate_limit(ident text, ep text, max_reqs integer,
-- window_seconds integer) already exists and is the mechanism every rate-limited
-- Edge surface uses. Verified live before deciding:
--
--   prosecdef = true, owner = postgres, proconfig = {search_path=""}
--   returns TABLE(allowed boolean, remaining integer, reset_at timestamptz)
--   has_function_privilege('anon',          ..., 'EXECUTE') = false
--   has_function_privilege('authenticated', ..., 'EXECUTE') = false
--   has_function_privilege('service_role',  ..., 'EXECUTE') = true
--   has_function_privilege('postgres',      ..., 'EXECUTE') = true
--
-- It is callable from inside rsvp_as_guest, and the reason is worth stating
-- rather than assuming, because the grant table above says anon cannot call it.
-- rsvp_as_guest is SECURITY DEFINER owned by postgres, so its body executes
-- with postgres as the effective user. The nested call is permission-checked
-- against postgres, not against the anonymous caller. The anonymous caller
-- still cannot invoke the limiter directly, which is the correct end state:
-- they cannot inspect their own budget, and they cannot burn someone else's.
--
-- Its backing table is public.api_rate_limits, PRIMARY KEY
-- (identifier, endpoint, window_start). Live, and in production use: 41,571
-- rows across 46 distinct endpoint labels at time of writing, highest observed
-- request_count 30. RLS is enabled on it with exactly one policy, FOR ALL TO
-- service_role. anon holds table-level grants on it from the baseline but has
-- no policy, so anon cannot read or write it directly; the definer path works
-- because postgres owns the table and holds rolbypassrls. Both halves of that
-- were introspected, per the composition rule.
--
-- No second limiter is created. Two limiters that disagree would be worse than
-- the current state, and the disagreement would most likely be about the fail
-- direction, which is precisely the decision below.
--
-- ---------------------------------------------------------------------------
-- WHAT IDENTITY THIS LIMITS ON, AND WHAT IS BEING ACCEPTED
--
-- There is no authenticated caller and PostgREST hands the function no IP, so
-- the only identities available are the arguments themselves. Every one of them
-- is attacker-controlled. That is the real constraint, and no choice here
-- escapes it. Three keys, each bounding a harm the others cannot see:
--
--   1. event id, burst      100 new RSVPs per event per 60s
--   2. event id, sustained  600 new RSVPs per event per 3600s
--   3. email,    sustained   10 new RSVPs per address per 3600s
--
-- WHY EVENT ID AT ALL, given it is the denial-of-service risk. Because it is
-- the ONLY key that bounds the actual harm. The harm is N distinct fabricated
-- addresses becoming N rows of PII in one customer's guest list, and an
-- attacker varies the email freely, so an email-keyed limit does not restrain
-- them by even one row. Limiting on the event is the only thing that caps the
-- flood, and a bound that the attacker chooses the key for is not a bound.
--
-- WHAT IS ACCEPTED: an attacker CAN burn a real event's window and cause
-- genuine guests to be refused for the remainder of it. That converts a spam
-- vector into a denial of service, and it is a real cost, not a hypothetical.
-- It is accepted on four specific grounds, all of which are properties of this
-- design rather than reassurances:
--
--   a. It is temporary and self-healing. check_and_increment_rate_limit uses a
--      floored fixed window, so the budget resets on the boundary. The worst
--      case is a guest waiting out the rest of a 60s or 3600s window, seeing a
--      message that tells them to retry, and succeeding. No state is
--      permanently poisoned and nothing needs an operator to unstick it.
--   b. It must be sustained. The attacker has to keep attacking, continuously,
--      to keep an event suppressed. The moment they stop, the next window is
--      clean.
--   c. The alternative is not "no denial of service". It is the status quo,
--      where the same attacker fills the guest list with thousands of fake
--      attendees, which denies the organizer a usable list AND leaves the
--      forged PII behind after the attack stops. The unbounded outcome is
--      strictly worse and it is not self-healing.
--   d. The numbers are sized so that reaching the cap is itself evidence of
--      attack (see below), and every refusal is now recorded in
--      api_rate_limits, which is an audit trail that does not exist today.
--
-- EMAIL AS A SECOND KEY, and why it is not redundant. Key 3 bounds a harm the
-- event keys structurally cannot see: signing ONE real person up to many
-- events. The event keys see only one row from that address per event and will
-- never fire. Here the attacker does NOT control the key, because the victim's
-- address is the whole point of the attack, so the limit binds. Its
-- denial-of-service surface is one address rather than one event, and a real
-- person RSVPing to more than ten DISTINCT events within an hour is not a
-- thing that happens.
--
-- What no key here bounds: request volume. See RESIDUALS.
--
-- ---------------------------------------------------------------------------
-- IDEMPOTENCY. A GUEST WHO DOUBLE-TAPS IS NOT CHARGED.
--
-- Checked rather than assumed, because the brief for this change made it a
-- requirement and because the answer decides where the limiter goes.
--
-- The function already returns early for a repeat submission: it selects an
-- existing row on (event_id, profile_id IS NULL, lower(btrim(guest_email))) and
-- RETURNs it before touching capacity or INSERT. That path is backed by a live
-- unique index, idx_event_rsvps_guest_email, confirmed present on prod.
--
-- So the limiter is placed AFTER that early return and immediately before the
-- INSERT. A repeat RSVP consumes no budget on any of the three keys, because it
-- creates no row. This is the difference the brief asked for, and it is load
-- bearing: without it, a guest on a flaky connection tapping five times would
-- spend five of an event's 100, and a real 200-guest event with ordinary
-- double-tapping could plausibly have exhausted a limit sized for 200.
--
-- A further consequence of the placement, and the cleanest way to state what
-- these limits mean: because a denial RAISEs and aborts the transaction, and
-- the limiter's increment is part of that same transaction, the increment rolls
-- back with it. The counter therefore counts COMMITTED guest RSVP rows, not
-- attempts. Every refused, invalid, past-event, closed, full, or duplicate call
-- costs the caller nothing and costs the event nothing. What is being rationed
-- is exactly the thing that causes the harm: rows of PII that persist.
--
-- ---------------------------------------------------------------------------
-- FAIL DIRECTION: OPEN ON A LIMITER FAULT, CLOSED ON A LIMITER DENIAL.
--
-- These are two different events and conflating them is how this goes wrong.
--
--   A DENIAL is an answer. allowed = false means the limiter did its job and
--   said no. Honored strictly: the RSVP is refused. A limit that can be talked
--   past is decorative, and this repo has just finished deleting an unenforced
--   reCAPTCHA control on the grounds that a control which looks present but
--   does not enforce is worse than no control (cec9a27e, "remove an unenforced
--   control rather than leave it looking present"). Doing the same thing here
--   under a different name would be indefensible.
--
--   A FAULT is not an answer. The limiter raising (api_rate_limits locked,
--   grants changed, statement timeout, the table gone) tells us nothing about
--   whether this caller is abusive. Failing closed on a fault means a fault in
--   the abuse control takes guest RSVP down for every real invitee at a
--   customer's event, on the night of the event. For a customer-facing RSVP
--   that is a self-inflicted outage, and it is a worse outcome than the abuse
--   it would prevent, which is bounded, reversible, and rarer than a database
--   hiccup. So: proceed with the RSVP.
--
-- This is not a novel judgment call. It is the convention the codebase already
-- follows, at supabase/functions/_shared/security.ts:115-118, in the SAME
-- limiter's other caller: "Fail open in case of DB error to prevent service
-- outage, but log it". Choosing the opposite here would mean the platform's two
-- users of one limiter disagreed about what its failure means.
--
-- FAILING OPEN SILENTLY IS THE ACTUAL DANGER, and it is handled. The fault path
-- RAISEs WARNING with the SQLSTATE, the message, and the key that faulted, so a
-- limiter that has quietly stopped limiting appears in the Postgres logs
-- instead of looking like a system with no abuse. An unobserved fail-open is
-- the unenforced-control failure again, one layer down.
--
-- The fail-open lives in ONE place, public.rsvp_guest_rate_ok, rather than
-- being written out three times. Three copies of a guard is three chances for
-- one of them to be one verb too narrow, which is the exact 2026-07-31 finding
-- that produced these rules.
--
-- ---------------------------------------------------------------------------
-- THE NUMBERS, AND THE REAL EVENT THEY WERE SIZED AGAINST
--
-- The named must-not-break scenario: a genuine event where 200 people RSVP
-- within one hour. A limit that blocks that is a bug, not a control.
--
--   Key 2, 600 per event per hour. Three times the 200-guest hour. To trip it,
--   a single event needs 600 DISTINCT new email addresses inside 60 minutes.
--   The largest live organization has nothing resembling that, and an event
--   that genuinely did would be the biggest thing on the platform by an order
--   of magnitude. This is the key that actually caps the flood.
--
--   Key 1, 100 per event per 60s. The 200-guest hour averages 3.3 per minute.
--   Even the most front-loaded real shape does not approach 100: an email blast
--   converting an implausible 30% within the first single minute of send is 60,
--   and a QR code at the door of a 200-person gala where every guest scans
--   within ten minutes is 20 per minute. Tripping this requires 100 distinct
--   new humans in 60 seconds, which is 1.7 per second sustained for a full
--   minute. Its job is not to catch humans; it is to stop the hourly budget
--   from being drained in six seconds, so that a flood takes at least six
--   minutes and a real guest arriving mid-attack still has windows that clear.
--
--   Key 3, 10 per address per hour. A real guest is 1. Ten distinct events for
--   one address inside an hour has no legitimate shape.
--
-- Sanity check against live data: 6 nonprofit_events rows exist, 1 currently
-- open for guest RSVP, and public.event_rsvps holds 0 rows. Nothing in
-- production is near any of these numbers, in either direction.
--
-- COULD THIS LOCK OUT A LEGITIMATE FLOW? Checked path by path:
--   * A guest RSVPing to an event, once: 1 against each of three budgets of
--     100, 600 and 10. No.
--   * The same guest tapping submit repeatedly: 0 against all three. The
--     idempotent early return fires first. No.
--   * A 200-person event over an hour: peak well under 100/min, total 200
--     against 600/hour, 1 per address. No.
--   * A 200-person event where all 200 arrive in the same minute: this one
--     WOULD throttle, at 100. Stated rather than glossed. The overflow guests
--     see "please try again in a minute", and the next window clears them. The
--     alternative reading, that 200 humans independently submitting inside the
--     same 60 seconds is a normal event shape, is not supportable.
--   * An authenticated member RSVPing with an account: unaffected. That path
--     is api.create('event_rsvps', ...) under the "Users can RSVP to events"
--     policy and never enters this function.
--   * An organizer reading their guest list: unaffected. Read policies are not
--     touched by this migration.
--   * Every existing rejection (invalid email, non-public event, past event,
--     closed registration, full event): unchanged, same messages, same
--     SQLSTATEs, and now provably free of limiter cost.
--
-- ---------------------------------------------------------------------------
-- WHY THIS IS SAFE
--
--   * No grant changes. rsvp_as_guest keeps EXECUTE for anon and authenticated
--     and nothing else, restated below so the file is self-contained.
--     CREATE OR REPLACE preserves ownership and privileges.
--   * No schema changes. No table, column, index, constraint, policy or trigger
--     is created, altered or dropped. No DML.
--   * No behavior removed. Every validity check, every error message, every
--     SQLSTATE and the idempotent return are byte-identical to the live
--     function. The only addition is three limiter calls on the new-row path.
--   * The new helper is SECURITY INVOKER, not DEFINER. It does not need to be a
--     definer: called from inside rsvp_as_guest it already runs as postgres. It
--     is the lower-privilege choice and it is explicitly revoked from PUBLIC,
--     anon and authenticated, so it adds no anonymous surface.
--   * public.event_rsvps holds 0 rows, so there is no production guest data for
--     this change to disturb, and the blast radius of a mistake is a feature
--     that has not yet carried a real guest.
--
-- POSTURE: SEC-02 does NOT move, and this is deliberate rather than a miss.
-- Its detector counts anon-reachable definer functions whose body names no
-- helper from AUTH_HELPERS (is_platform_admin, is_member_of_tenant,
-- nonprofit_team_role_tier, check_nonprofit_access, auth.uid). Neither
-- rsvp_as_guest nor check_and_increment_rate_limit names one, before or after
-- this change, so the live count stays at 26, matching
-- security_posture_baseline.json exactly. That is correct: a rate limit is not
-- an authorization check and must not be allowed to look like one on a ratchet.
-- Verified against prod rather than reasoned about. SEC-01 (6) and SEC-06 (18)
-- are untouched, since no policy and no table grant changes here.
--
-- ---------------------------------------------------------------------------
-- RESIDUALS, named so the next reader does not have to rediscover them
--
--   1. REQUEST VOLUME IS STILL UNBOUNDED. These limits ration committed rows,
--      not calls. An attacker can hammer the endpoint with invalid emails or
--      dead event ids forever and never touch a counter, because those paths
--      RAISE and roll the increment back. That is a CPU and log concern rather
--      than a PII concern, and the correct place for it is a per-IP limit at
--      the CDN or edge, exactly as 20260730180100's header said. This migration
--      closes the PII half of that follow-on and does not close the other half.
--   2. NO EMAIL CONFIRMATION. Still true, still from the same header. Addresses
--      entered here are unverified, so a bounded number of plausible fakes can
--      still land. Confirmation is the durable fix and it is a product change,
--      not a migration.
--   3. api_rate_limits HAS NO RETENTION. 41,571 rows and no cron prunes it
--      (checked: no cron.job command references it). This adds up to 3 rows per
--      committed guest RSVP. Negligible next to the existing 46 endpoints, but
--      the table grows without bound platform-wide and that predates and
--      outlives this change.
--   4. The three limiter calls each open a plpgsql subtransaction and take a
--      brief row lock on the per-event counter, so concurrent RSVPs to one
--      event serialize on it for the rest of the transaction. At these volumes
--      this is not measurable; at hundreds per second per event it would be,
--      and that is far above the caps.
--   5. public.public_map_items_sync_from_location(uuid) is the ONLY other
--      anon-executable SECURITY DEFINER function on prod that is directly
--      callable and writes. It is NOT this bug: it writes no PII, takes only an
--      id, derives every value from nonprofit_locations and nonprofits, gates
--      on org status, is_published, location status, deleted_at and coordinate
--      validity, and upserts ON CONFLICT (source_table, source_id), so repeated
--      calls converge rather than accumulate. It is unbounded in calls but not
--      in rows. Named here because someone asking "does this gap exist
--      elsewhere" deserves the answer without re-deriving it. The other three
--      anon-executable definer writers (enqueue_phil_knowledge_index,
--      enqueue_phil_knowledge_index_workspace_file,
--      public_map_items_after_location_row) all return trigger and cannot be
--      invoked directly.
--
-- ---------------------------------------------------------------------------
-- VERIFIED ON THE LIVE DATABASE, 2026-08-03, BEFORE WRITING
--   1. rsvp_as_guest: prosecdef true, anon EXECUTE true, search_path "", owner
--      postgres. Live body matches 20260730180100 exactly and contains no rate,
--      throttle, cooldown or per-caller limit.
--   2. check_and_increment_rate_limit EXISTS with signature
--      (text, text, integer, integer) returning
--      TABLE(allowed, remaining, reset_at); anon and authenticated EXECUTE
--      false, service_role and postgres EXECUTE true.
--   3. api_rate_limits: PK (identifier, endpoint, window_start), RLS enabled,
--      not forced, owner postgres, single policy FOR ALL TO service_role.
--      postgres has rolbypassrls, so the definer path works and the anon path
--      does not. 41,571 rows, 46 endpoint labels, none matching '%rsvp%', so
--      the three labels introduced here collide with nothing.
--   4. event_rsvps: 0 rows. idx_event_rsvps_guest_email present.
--      Policies are SELECT to authenticated, plus INSERT and ALL to PUBLIC both
--      predicated on profile_id = auth.uid(), which is never true for anon or
--      for a guest row. The anonymous write path really is this function alone.
--   5. nonprofit_events: 6 rows, 1 open for guest RSVP, 4 with max_capacity
--      NULL (so 4 of 6 have no row cap at all today).
--   6. Detector counts run verbatim against prod: SEC-01 = 6, SEC-02 = 26,
--      SEC-06 = 18, all three matching security_posture_baseline.json.
--   7. No cron job references api_rate_limits.
-- ---------------------------------------------------------------------------

begin;

-- A. The bound, in one place.
--
-- SECURITY INVOKER on purpose. Called from rsvp_as_guest it already runs as
-- postgres, which holds EXECUTE on the limiter, so a definer here would add
-- privilege for no reason. Revoked from the browser roles below so it is not a
-- new anonymous surface.
--
-- Returns TRUE when the caller may proceed. The fail-open lives here and
-- nowhere else.
create or replace function public.rsvp_guest_rate_ok(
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
    -- FAIL OPEN, LOUDLY. A fault in the abuse control must not take guest RSVP
    -- down during a live customer event, and it must not be silent either. See
    -- FAIL DIRECTION section above, and _shared/security.ts:115 for the same
    -- decision on the same limiter.
    raise warning
      'rsvp_as_guest rate limiter unavailable (endpoint=%, sqlstate=%): %',
      p_endpoint, sqlstate, sqlerrm;
    return true;
end;
$$;

comment on function public.rsvp_guest_rate_ok(text, text, integer, integer) is
  'Abuse bound for public.rsvp_as_guest. Wraps check_and_increment_rate_limit and returns true when the caller may proceed. Fails OPEN with a WARNING if the limiter itself errors, matching checkRateLimitDb in supabase/functions/_shared/security.ts; a limiter DENIAL is still honored. Not callable by anon or authenticated.';

-- Internal helper. It must never become a second anonymous surface, and new
-- functions get EXECUTE for PUBLIC by default, so this is not optional.
revoke all on function public.rsvp_guest_rate_ok(text, text, integer, integer)
  from public, anon, authenticated;

-- B. The same function, with the bound added on the new-row path only.
--
-- Every check, message and SQLSTATE below is unchanged from 20260730180100.
-- The ONLY difference is the block marked "ABUSE BOUND".
create or replace function public.rsvp_as_guest(
  p_event_id uuid,
  p_guest_email text,
  p_guest_name text default null,
  p_guest_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event   public.nonprofit_events%rowtype;
  v_email   text := lower(btrim(p_guest_email));
  v_rsvp_id uuid;
  v_taken   integer;
begin
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'A valid email is required to RSVP'
      using errcode = 'check_violation';
  end if;

  select * into v_event from public.nonprofit_events where id = p_event_id;

  -- One message for "no such event" and "not open to the public", so this
  -- function cannot be used to discover which private event ids exist.
  if not found
     or not coalesce(v_event.is_public, true)
     or not coalesce(v_event.is_published, true) then
    raise exception 'This event is not open for public RSVP'
      using errcode = 'insufficient_privilege';
  end if;

  if v_event.event_date < now() then
    raise exception 'This event has already happened'
      using errcode = 'check_violation';
  end if;

  if v_event.registration_deadline is not null
     and v_event.registration_deadline < now() then
    raise exception 'Registration for this event has closed'
      using errcode = 'check_violation';
  end if;

  -- Already here? Hand back the same row.
  --
  -- This return is deliberately AHEAD of the abuse bound below. A guest who
  -- taps twice creates no row, so they are charged nothing. Only genuinely new
  -- heads are rationed.
  select id into v_rsvp_id
  from public.event_rsvps
  where event_id = p_event_id
    and profile_id is null
    and lower(btrim(guest_email)) = v_email;

  if found then
    return v_rsvp_id;
  end if;

  -- Capacity is checked only for a genuinely new head, so the idempotent path
  -- above still works for someone who already has a seat at a full event.
  if v_event.max_capacity is not null then
    select count(*) into v_taken
    from public.event_rsvps
    where event_id = p_event_id and status <> 'cancelled';

    if v_taken >= v_event.max_capacity then
      raise exception 'This event is full'
        using errcode = 'check_violation';
    end if;
  end if;

  -- ======================= ABUSE BOUND (new) ==============================
  -- The last gate before a row of PII exists. Reached only when we have
  -- decided to create one, so the counters count committed rows rather than
  -- attempts: a denial RAISEs, the transaction aborts, and the increment rolls
  -- back with it.
  --
  -- errcode check_violation, matching "This event is full" directly above.
  -- These are the same kind of answer (a capacity refusal the guest can act
  -- on), the client already surfaces that class of message verbatim
  -- (src/features/events/EventView.tsx:180-196), and introducing a SQLSTATE the
  -- RSVP form has never seen would risk a worse toast than the one it handles.

  -- Burst, per event. Stops the hourly budget being drained in seconds.
  if not public.rsvp_guest_rate_ok(
       'event:' || p_event_id::text, 'GUEST-RSVP:event-burst', 100, 60) then
    raise exception 'Too many people are RSVPing to this event right now. Please try again in a minute.'
      using errcode = 'check_violation';
  end if;

  -- Sustained, per event. The key that actually caps a flood of fabricated
  -- attendees. 3x the 200-guests-in-an-hour scenario this was sized against.
  if not public.rsvp_guest_rate_ok(
       'event:' || p_event_id::text, 'GUEST-RSVP:event-hour', 600, 3600) then
    raise exception 'This event has taken an unusual number of RSVPs in the past hour and is pausing new ones. Please try again later.'
      using errcode = 'check_violation';
  end if;

  -- Sustained, per address. Bounds using this endpoint to sign one real person
  -- up to many events, which neither event key can see. A real guest scores 1.
  if not public.rsvp_guest_rate_ok(
       'email:' || v_email, 'GUEST-RSVP:email-hour', 10, 3600) then
    raise exception 'This email address has RSVPed to too many events recently. Please try again later.'
      using errcode = 'check_violation';
  end if;
  -- ===================== end ABUSE BOUND ==================================

  insert into public.event_rsvps
    (event_id, nonprofit_id, profile_id, status, guest_name, guest_email,
     guest_phone, metadata)
  values
    (p_event_id, v_event.nonprofit_id, null, 'committed',
     nullif(btrim(p_guest_name), ''), v_email,
     nullif(btrim(p_guest_phone), ''),
     jsonb_build_object('source', 'guest_rsvp', 'rsvped_at', now()))
  returning id into v_rsvp_id;

  return v_rsvp_id;
end;
$$;

comment on function public.rsvp_as_guest(uuid, text, text, text) is
  'The only anonymous write path into event_rsvps. Forces profile_id NULL, refuses non-public / unpublished / past / closed / full events, and is idempotent per email. Rate bounded per event (100/60s, 600/3600s) and per email (10/3600s) on the new-row path only, via public.rsvp_guest_rate_ok; repeat RSVPs cost nothing. Revoke this to close guest RSVP entirely.';

-- Restated so this file is self-contained about reachability. CREATE OR REPLACE
-- preserves privileges, so this is the existing state written down, not a
-- change: anon and authenticated only, nothing else, and still no table-level
-- anon policy on event_rsvps.
revoke all on function public.rsvp_as_guest(uuid, text, text, text) from public;
grant execute on function public.rsvp_as_guest(uuid, text, text, text) to anon, authenticated;

commit;

-- ---------------------------------------------------------------------------
-- POST-APPLY VERIFICATION (run all nine)
--
--   1. Reachability is unchanged. Guest RSVP is still public:
--        select has_function_privilege('anon',
--                 'public.rsvp_as_guest(uuid,text,text,text)', 'EXECUTE');
--      -> true. If this is false, the feature is broken, not secured.
--
--   2. The helper is NOT a new anonymous surface:
--        select has_function_privilege('anon',
--                 'public.rsvp_guest_rate_ok(text,text,integer,integer)',
--                 'EXECUTE') as anon,
--               has_function_privilege('authenticated',
--                 'public.rsvp_guest_rate_ok(text,text,integer,integer)',
--                 'EXECUTE') as auth;
--      -> false, false.
--
--   3. HAPPY PATH, from the browser with the publishable key, on a public,
--      published, upcoming event:
--        select public.rsvp_as_guest('<event id>', 'guest@example.com',
--                                    'Guest', null);
--      -> returns a uuid. The RSVP form shows "RSVP confirmed."
--
--   4. IDEMPOTENCY IS STILL FREE. Immediately repeat the exact call in 3.
--      -> returns the SAME uuid, and:
--        select endpoint, request_count from public.api_rate_limits
--        where identifier in ('event:<event id>', 'email:guest@example.com')
--          and endpoint like 'GUEST-RSVP:%';
--      -> counts are 1, not 2. This is the check that proves a double-tapping
--         guest is not charged. If any count is 2, the limiter has been placed
--         ahead of the idempotent return and must be moved back.
--
--   5. THE BOUND ACTUALLY BINDS. In a scratch transaction, call rsvp_as_guest
--      101 times with 101 distinct addresses against one event inside 60s.
--      -> calls 1-100 succeed; 101 raises "Too many people are RSVPing to this
--         event right now." Then confirm the counter stopped at the cap:
--        select request_count from public.api_rate_limits
--        where identifier = 'event:<event id>'
--          and endpoint = 'GUEST-RSVP:event-burst';
--      -> 100. ROLL THIS BACK; it is a write test against a customer table.
--
--   6. Per-address bound: 11 distinct events, one address, within an hour
--      -> the 11th raises "This email address has RSVPed to too many events
--         recently."
--
--   7. FAIL OPEN IS REAL, and this is the one that is easy to skip and is the
--      whole basis of the fail-direction argument. In a transaction that will
--      be rolled back:
--        begin;
--          alter function public.check_and_increment_rate_limit(
--            text, text, integer, integer) rename to cair_tmp;
--          select public.rsvp_as_guest('<event id>', 'failopen@example.com',
--                                      null, null);
--        rollback;
--      -> the RSVP SUCCEEDS and a WARNING appears naming the endpoint and
--         SQLSTATE. If it raises instead, the fail direction is inverted and
--         a limiter outage will take guest RSVP down.
--
--   8. Nothing else changed. Re-confirm each pre-existing rejection still has
--      its original message and SQLSTATE: invalid email, a private or
--      unpublished event, a past event, a passed registration_deadline, and a
--      full event. Also confirm none of them incremented a GUEST-RSVP counter,
--      since a rejected call must cost nothing.
--
--   9. Posture did not move:
--        npm run security:posture
--      -> SEC-01 = 6, SEC-02 = 26, SEC-06 = 18, unchanged. Do NOT run
--         --update-baseline; this migration is not supposed to improve any of
--         the three, and a ratchet that moves here would mean something
--         unintended happened.
-- ---------------------------------------------------------------------------
