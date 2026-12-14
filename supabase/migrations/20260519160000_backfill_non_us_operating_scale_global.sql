-- Non-US nonprofits: set operating_scale for GLOBAL discovery dial visibility.
-- Safe to re-run (only touches NULL scale rows outside US).

UPDATE public.nonprofits
SET
  operating_scale = 'global',
  operating_scale_rationale = COALESCE(
    operating_scale_rationale,
    'International organization — global discovery tier (viewing only).'
  )
WHERE operating_scale IS NULL
  AND country IS NOT NULL
  AND upper(trim(country)) <> 'US';
