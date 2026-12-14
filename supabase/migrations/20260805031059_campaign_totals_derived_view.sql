-- 20260805031059_campaign_totals_derived_view.sql
--
-- Derive campaign totals from gifts instead of trusting a stored number.
--
-- `campaigns.raised` and `campaigns.donor_count` are stored columns that nothing
-- recomputes. Verified against prod 2026-08-04, they are not merely stale, they
-- are unfounded: the three live campaigns display $6,200 / $18,450 / $12,000 with
-- ZERO gifts behind any of them, while $120,100 of real gifts sits attributed to
-- campaign names that have no row. Every campaign number the product shows today
-- is a seed value, not a measurement.
--
-- THIS MIGRATION DOES NOT DROP OR OVERWRITE THOSE COLUMNS, on purpose. Until the
-- unmatched gifts from the FK migration are resolved by a human, the derived
-- total for most campaigns is $0, and replacing the displayed figure with $0 in
-- one step would look like data loss to whoever opens the page. The view is added
-- alongside so the two can be compared, the app can be switched over
-- deliberately, and the stored columns retired in a later migration once the
-- numbers agree.
--
-- A view rather than a trigger: totals are read far more often than gifts are
-- written, there is no cache to invalidate, and a trigger that silently
-- disagreed with the gifts is the failure mode being fixed. If reads become hot,
-- promote to a materialized view with a refresh, not back to a stored column.

create or replace view public.campaign_totals as
select
  c.id                                              as campaign_id,
  c.nonprofit_id,
  coalesce(sum(d.amount), 0)::numeric(14, 2)        as raised_derived,
  count(d.id)                                       as gifts_count,
  -- Distinct HUMANS where identifiable, falling back to the gift row so an
  -- anonymous gift still counts as one supporter rather than vanishing.
  count(distinct coalesce(d.donor_id::text, d.profile_id::text, d.id::text))
                                                    as donor_count_derived,
  case when count(d.id) = 0 then null
       else (sum(d.amount) / count(d.id))::numeric(14, 2)
  end                                               as average_gift,
  min(d.created_at)                                 as first_gift_at,
  max(d.created_at)                                 as last_gift_at
from public.campaigns c
left join public.donations d
  on d.campaign_id = c.id
group by c.id, c.nonprofit_id;

comment on view public.campaign_totals is
  'Campaign money derived from gifts joined on donations.campaign_id. Authoritative. campaigns.raised and campaigns.donor_count are legacy stored values retained only for comparison during cutover.';

-- The view runs as its caller (default `security_invoker = off` would run as the
-- owner and bypass the callers RLS on donations). Setting it explicitly keeps
-- donation visibility governed by the existing donations policies rather than by
-- this view's owner.
alter view public.campaign_totals set (security_invoker = on);

-- REVIEW NOTE. Compare stored against derived before switching any UI over:
--
--   select c.name, c.raised as stored, t.raised_derived, t.gifts_count
--   from public.campaigns c
--   join public.campaign_totals t on t.campaign_id = c.id
--   order by c.name;
--
-- Expect every `raised_derived` to be 0 until the unmatched gifts in
-- 20260805031057 are resolved. That gap IS the finding, not a bug in this view.
