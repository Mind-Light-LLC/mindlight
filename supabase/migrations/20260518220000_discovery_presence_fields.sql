-- Discovery Map presence: per-program and per-campaign public visibility.
--
-- Part of the org-controlled public presence feature. A nonprofit picks which
-- programs and campaigns appear on its public Discovery Map profile and gives
-- each a short, public-facing blurb that is distinct from the internal record.
--
-- The public_map_items triggers already re-sync the public map when a campaign
-- show_on_map flag flips; this migration adds the program-level visibility flag
-- and the public copy fields the editor and the public page read from.

ALTER TABLE public.nonprofit_programs
  ADD COLUMN IF NOT EXISTS show_in_public_profile boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_blurb text;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS public_summary text;

COMMENT ON COLUMN public.nonprofit_programs.show_in_public_profile IS 'Org-controlled: show this program on the public Discovery Map profile.';
COMMENT ON COLUMN public.nonprofit_programs.public_blurb IS 'Org-controlled short public description of the program (distinct from the internal description).';
COMMENT ON COLUMN public.campaigns.public_summary IS 'Org-controlled short public summary shown on the Discovery Map (distinct from the internal description).';
