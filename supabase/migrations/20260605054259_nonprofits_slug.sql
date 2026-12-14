-- nonprofits.slug: stable public identifier for the public org page, public API, and embed.
-- Campaigns already have public_slug; orgs do not. Nullable now; backfilled by a follow-up
-- script (slug derived from name plus a short id suffix) before the public API/embed ships.
-- Additive. No existing data is modified.

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS slug text;

-- Case-insensitive uniqueness, enforced only where a slug is set.
CREATE UNIQUE INDEX IF NOT EXISTS uq_nonprofits_slug_lower
  ON public.nonprofits (lower(slug))
  WHERE slug IS NOT NULL;

COMMENT ON COLUMN public.nonprofits.slug IS
  'Stable public URL identifier for the org public page, public API, and embed. Nullable until backfilled.';
