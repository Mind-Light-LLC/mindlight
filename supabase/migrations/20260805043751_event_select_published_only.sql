-- 20260805043751_event_select_published_only.sql
--
-- Allocated by: npm run migrations:new -- event_select_published_only
--
-- Narrow the public read on nonprofit_events to events the org actually published.
--
-- Before this migration, nonprofit_events_select_norm had USING (true OR <ownership>).
-- The leading true short-circuits, so anon read every row: drafts, unpublished events
-- and events explicitly flagged is_public = false alike. Verified live 2026-08-04 with
-- pg_get_expr over pg_policy, and has_table_privilege('anon', ..., 'SELECT') returns t.
--
-- The true is NOT normalizer damage. The policy comment records this policy as the OR
-- of "Events are viewable by everyone" and "Owners/Admins can manage events", so a
-- blanket public read was the original intent. It predates the draft concept. Now that
-- event-create writes status = 'draft' with is_published = false, that blanket read
-- serves drafts to logged out browsers, which is what this narrows.
--
-- This edits the _norm policy ITSELF rather than recreating a source policy under its
-- old name. On a normalized table the _norm copy is the one that decides, so dropping
-- and recreating a source policy is a silent no op. That is the 2026-08-03 normalizer
-- trap, which already defeated one shipped RLS fix.
--
-- Blast radius, checked before writing: all 6 live rows are is_published = true and
-- is_public = true, so nothing currently visible becomes hidden. Not destructive: no
-- data is touched and no column changes.

begin;

drop policy if exists nonprofit_events_select_norm on public.nonprofit_events;

create policy nonprofit_events_select_norm
  on public.nonprofit_events
  for select
  to anon, authenticated
  using (
    -- Branch 1, the narrowed public read. Two independent conditions hide a Phil
    -- draft: the handler sets is_published = false AND status = 'draft', so either
    -- alone is sufficient. The coalesce defaults match the column defaults (both
    -- booleans default true, status defaults 'upcoming'), so a legacy row that
    -- predates the flags stays exactly as visible as it is today.
    (
      coalesce(is_published, true)
      and coalesce(is_public, true)
      and coalesce(status, 'upcoming') <> 'draft'
    )

    -- Branch 2, the org owner. Carried unchanged from the pre normalization
    -- "Owners/Admins can manage events" predicate.
    or nonprofit_id in (
      select id from public.nonprofits where owner_id = (select auth.uid())
    )

    -- Branch 3, the org's own team. Deliberately WIDER than the predicate this
    -- replaces, which admitted only admin, owner and executive_director. A staffer
    -- has to be able to see their own org's drafts in the events workspace, and
    -- today they can, because the effective policy is true for everyone. Keeping
    -- the old role list would have turned a security fix into a regression for
    -- every non admin member.
    --
    -- status = 'active' is tested and is not optional. Omitting exactly this test
    -- is why a revoked admin kept UPDATE on public.nonprofits until 2026-08-04.
    or nonprofit_id in (
      select nonprofit_id
      from public.nonprofit_team
      where profile_id = (select auth.uid())
        and status = 'active'
    )
  );

comment on policy nonprofit_events_select_norm on public.nonprofit_events is
  'normalized 2026-08-03, OR of: Events are viewable by everyone | Owners/Admins can manage events. Narrowed 2026-08-05: the everyone branch now requires is_published and is_public and a non draft status, so drafts are org only. Team branch widened to any active member and gained a status test.';

commit;
