-- Derived giving rollups: turn "who do I call this week, and for how much"
-- from a client-side aggregate into a query.
--
-- WHY DERIVED AND NOT STORED. public.crm_contacts already carries total_given,
-- gift_count, first_gift_date and last_gift_date, and donor-rfm-backfill already
-- exists to fill them. Measured on prod 2026-08-23: 4,214 contacts, ZERO with any
-- of the four populated, while the same worker's linkage half had written
-- donations.crm_contact_id on 207 of 211 gifts. A second copy of the truth was
-- wrong for as long as nobody looked at it. A view cannot drift from donations,
-- needs no worker and no cron, and is correct the moment a gift lands.
--
-- This migration does NOT touch those columns or that worker. Superseding them is
-- a separate decision.
--
-- SECURITY. Both views are security_invoker, so they hold no privileges of their
-- own and every row is filtered by the caller's own RLS on public.donations. A
-- bare CREATE VIEW runs as its OWNER and would hand every org's donors to any
-- caller who could reach the view. Grants are withheld from anon and PUBLIC
-- rather than narrowed, because a view is born granted to PUBLIC here.
--
-- Additive and reversible: drop view.

-- ---------------------------------------------------------------------------
-- 1. donor_giving_rollup — facts only, no judgement.
-- ---------------------------------------------------------------------------
create or replace view public.donor_giving_rollup
with (security_invoker = true) as
with gift as (
  select
    d.nonprofit_id,
    -- The donorKey.ts derivation, VERBATIM. If this expression and
    -- donorKeyForDonation() ever disagree, a donor's rollup and the notes
    -- written about that same donor stop joining. Asserted by a unit test.
    case
      when nullif(btrim(coalesce(d.donor_email, '')), '') is not null
        then lower(btrim(d.donor_email))
      when lower(btrim(coalesce(d.donor_name, ''))) not in ('', 'unknown')
        then 'name:' || lower(btrim(d.donor_name))
      else null
    end                                                        as donor_key,
    d.crm_contact_id,
    nullif(btrim(coalesce(d.donor_name, '')), '')              as donor_name,
    lower(nullif(btrim(coalesce(d.donor_email, '')), ''))      as donor_email,
    d.amount,
    -- received_date is null on 4 of 211 live rows; created_at is NOT NULL, so
    -- the coalesce can never yield null and there is no undated branch.
    coalesce(d.received_date, (d.created_at at time zone 'utc')::date) as gift_date,
    coalesce(d.is_recurring, false)                            as is_recurring,
    coalesce(d.is_anonymous, false)                            as is_anonymous
  from public.donations d
  -- Pending and refunded gifts must never count toward a total the org will ask
  -- against. Currently a no-op on prod (all 211 rows are 'completed'), which is
  -- why a unit test covers it rather than the data.
  where d.status = 'completed'
)
select
  g.nonprofit_id,
  g.donor_key,
  -- The contact link is an ATTRIBUTE of the grouped key, never the key. Keying
  -- on it would split a donor whose gifts are partly linked (4 of 211 are not)
  -- into two rows.
  (array_agg(g.crm_contact_id) filter (where g.crm_contact_id is not null))[1]
                                                     as crm_contact_id,
  (array_agg(g.donor_name order by g.gift_date desc)
     filter (where g.donor_name is not null))[1]     as display_name,
  (array_agg(g.donor_email order by g.gift_date desc)
     filter (where g.donor_email is not null))[1]    as email,
  min(g.gift_date)                                   as first_gift_date,
  max(g.gift_date)                                   as last_gift_date,
  count(*)::integer                                  as gift_count,
  sum(g.amount)                                      as total_given,
  max(g.amount)                                      as largest_gift,
  round(avg(g.amount), 2)                            as avg_gift,
  (array_agg(g.amount order by g.gift_date desc))[1] as last_gift_amount,
  count(distinct extract(year from g.gift_date))::integer as giving_years,
  bool_or(g.is_recurring)                            as has_recurring,
  -- Anonymity here means "do not list me publicly", NOT "we do not know who
  -- this is". Anonymous gifts are counted; excluding them would understate a
  -- major donor's lifetime total to the staff member about to thank them.
  bool_or(g.is_anonymous)                            as has_anonymous_gifts
from gift g
where g.donor_key is not null
group by g.nonprofit_id, g.donor_key;

comment on view public.donor_giving_rollup is
  'Per-donor lifetime giving, derived from completed donations and keyed by the '
  'donorKey.ts identity (email, else name:<name>). security_invoker: rows are '
  'filtered by the caller''s own RLS on public.donations.';

-- ---------------------------------------------------------------------------
-- 2. donor_call_list — the opinionated layer. Segment, ask, and an ordering.
-- ---------------------------------------------------------------------------
create or replace view public.donor_call_list
with (security_invoker = true) as
with base as (
  select
    r.*,
    (current_date - r.last_gift_date)::integer as days_since_last_gift,
    (current_date - r.first_gift_date)::integer as days_since_first_gift
  from public.donor_giving_rollup r
),
segmented as (
  select
    b.*,
    case
      -- A single gift inside 90 days is a NEW donor, not an active one: the
      -- job is second-gift conversion, which is a different ask and a
      -- different script.
      when b.gift_count = 1 and b.days_since_first_gift < 90     then 'new'
      when b.days_since_last_gift < 365                          then 'active'
      -- LYBUNT: gave Last Year, Unfortunately Not This year.
      when b.days_since_last_gift < 730                          then 'lybunt'
      -- SYBUNT: gave Some Year, Unfortunately Not This year.
      when b.days_since_last_gift < 1825                         then 'sybunt'
      else 'lapsed'
    end as segment
  from base b
)
select
  s.nonprofit_id,
  s.donor_key,
  s.crm_contact_id,
  s.display_name,
  s.email,
  s.first_gift_date,
  s.last_gift_date,
  s.gift_count,
  s.total_given,
  s.largest_gift,
  s.avg_gift,
  s.last_gift_amount,
  s.giving_years,
  s.has_recurring,
  s.has_anonymous_gifts,
  s.days_since_last_gift,
  s.segment,
  -- SUGGESTED ASK, stated plainly so a fundraiser can argue with it.
  --   base = the donor's largest previous gift.
  --   Upgrade (x1.25) only for a donor who is currently giving AND has given
  --   more than once, i.e. a demonstrated pattern rather than one gift.
  --   Recovery segments are asked at their best previous gift and never above
  --   it: the goal is renewal, and an inflated ask reads as not knowing them.
  -- Rounded so the number is sayable out loud.
  case
    when s.largest_gift is null then null
    else (
      with raw as (
        select case
          when s.segment in ('active', 'new') and s.gift_count >= 2
            then s.largest_gift * 1.25
          else s.largest_gift
        end as v
      )
      select case
        when raw.v < 100  then round(raw.v / 5) * 5
        when raw.v < 1000 then round(raw.v / 25) * 25
        else                   round(raw.v / 100) * 100
      end
      from raw
    )
  end as suggested_ask,
  -- CALL PRIORITY, lower is sooner. Ordering reflects yield, not recency:
  --   1 lybunt        proven, recent, and one ask from renewing. Highest yield.
  --   2 slipping      still 'active' but past 9 months. The cheapest save there
  --                   is, because it happens BEFORE they lapse.
  --   3 new           second-gift conversion decays fast.
  --   4 sybunt        recoverable, colder.
  --   5 active        recently gave; steward, do not ask again yet.
  --   6 lapsed        5+ years. Reactivation is a campaign, not a call.
  case
    when s.segment = 'lybunt'                                      then 1
    when s.segment = 'active' and s.days_since_last_gift >= 270    then 2
    when s.segment = 'new'                                         then 3
    when s.segment = 'sybunt'                                      then 4
    when s.segment = 'active'                                      then 5
    else                                                                6
  end as call_priority
from segmented s;

comment on view public.donor_call_list is
  'donor_giving_rollup plus lifecycle segment, a suggested ask and a call '
  'priority. Answers "who do I call this week, and for how much". '
  'security_invoker: inherits the caller''s RLS on public.donations.';

-- ---------------------------------------------------------------------------
-- 3. Grants. Withheld from anon and PUBLIC rather than narrowed.
-- ---------------------------------------------------------------------------
revoke all on public.donor_giving_rollup from public, anon;
revoke all on public.donor_call_list      from public, anon;

grant select on public.donor_giving_rollup to authenticated, service_role;
grant select on public.donor_call_list      to authenticated, service_role;
