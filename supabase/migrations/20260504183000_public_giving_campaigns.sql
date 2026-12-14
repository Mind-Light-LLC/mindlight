-- Public hosted giving pages + embed support — campaign flags and layout variant.

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS public_giving_enabled boolean DEFAULT false NOT NULL;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS public_slug text;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS giving_embed_allowlist_domains text[] DEFAULT '{}'::text[];

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS giving_layout_variant text DEFAULT 'default'::text;

COMMENT ON COLUMN public.campaigns.public_giving_enabled IS 'When true and Stripe/gates pass, hosted /donate page may resolve.';
COMMENT ON COLUMN public.campaigns.public_slug IS 'Optional vanity segment for public URLs within nonprofit scope.';
COMMENT ON COLUMN public.campaigns.giving_embed_allowlist_domains IS 'Allowed parent origins for iframe embedding (full URLs hostnames). Empty = allow any parent (see CSP on CDN).';
COMMENT ON COLUMN public.campaigns.giving_layout_variant IS 'Hosted/embed layout preset (default, story_first, thermometer_first, entities_first).';

CREATE UNIQUE INDEX IF NOT EXISTS campaigns_nonprofit_public_slug_unique
  ON public.campaigns (nonprofit_id, lower(trim(public_slug)))
  WHERE public_slug IS NOT NULL AND trim(public_slug) <> '';
