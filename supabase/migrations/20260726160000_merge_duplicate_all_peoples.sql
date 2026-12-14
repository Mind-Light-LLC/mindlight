-- Retire the duplicate All Peoples Community Center row.
--
-- The directory holds this organization twice because the two onboarding arms spelled its EIN
-- differently. public.nonprofits carries UNIQUE (ein), so '952669400' and '95-2669400' read as
-- two distinct values and the unique index never fired. See the canonical EIN format migration
-- that follows this one.
--
-- Surviving row  aa8145c3-81e8-4457-b148-d1b5ca55a65e  (source manual, created 2026-02-24)
--   street address 822 E. 20th Street, Los Angeles, CA 90011
--   street-precision coordinate, a logo, and two nonprofit_team members attached
--
-- Retired row    788f32f6-cb0b-4f27-a23f-7d96f0e0a802  (source scout_onboard, created 2026-06-27)
--   location only "Los Angeles, CA", coordinate is the downtown centroid, no logo, no team
--
-- The retired row is held at pending_review with its ein nulled rather than deleted. That frees
-- the unique constraint, removes it from the public map (which reads status='active'), keeps
-- every foreign key intact, and stays reversible. The nulled EIN and the surviving row id are
-- recorded in data_sources so the merge is auditable and can be undone.
--
-- Scoped to one id and guarded on ein_norm, so a re-run after the ein has been nulled is a
-- no-op rather than a second mutation. Not a mass update: exactly one row.

update public.nonprofits
set
  status = 'pending_review',
  ein = null,
  data_sources = coalesce(data_sources, '{}'::jsonb) || jsonb_build_object(
    'merge',
    jsonb_build_object(
      'reason', 'duplicate_ein_format_split',
      'retired_ein', ein,
      'merged_into', 'aa8145c3-81e8-4457-b148-d1b5ca55a65e',
      'retired_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )
  )
where id = '788f32f6-cb0b-4f27-a23f-7d96f0e0a802'
  and ein_norm = '952669400';
