-- Per-org Discovery Map appearance: a curated theming bag.
--
-- Holds the org's chosen background (preset id or uploaded image), scrim
-- opacity, font pairing, and accent color for its public profile. Curated
-- options only — see src/features/discovery-public/theme/appearancePresets.ts.
--
-- The existing theme_color enum column is kept: it remains the coarse accent
-- fallback when appearance carries no explicit accentHex. Verification surfaces
-- are never themed by this bag.

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS appearance jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.nonprofits.appearance IS 'Curated Discovery Map appearance: { backgroundPreset, backgroundImageUrl, scrim, fontPairing, accentHex }. Verification surfaces are never themed by this.';
