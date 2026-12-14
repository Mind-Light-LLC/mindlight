/**
 * @module features/discovery-public
 *
 * Public Discovery Map profile helpers, routes, and theme exports.
 */
export { DiscoveryProfileSheet } from './DiscoveryProfileSheet/DiscoveryProfileSheet';
export { NonprofitProfilePage } from './NonprofitProfilePage/NonprofitProfilePage';
export {
  buildProfileMeta,
  buildNonprofitJsonLd,
} from './NonprofitProfilePage/nonprofitProfileMeta';
export type { ProfileMeta } from './NonprofitProfilePage/nonprofitProfileMeta';
export {
  resolvePreviewModel,
  resolveGivingStatus,
  resolvePurposeLine,
  legibleAccent,
  onAccentText,
  youTubeThumbnail,
  resolveSocialLinks,
} from './previewProfile/previewProfileModel';
export { resolveFilmEmbed, isEmbeddableFilmUrl, filmThumbnail } from './previewProfile/filmEmbed';
export type { FilmEmbed, FilmProvider } from './previewProfile/filmEmbed';
export {
  resolveTransparency,
  resolveSpendingSplit,
  resolveTransparencyDocuments,
} from './previewProfile/transparencyModel';
export type {
  TransparencyModel,
  TransparencySplit,
  TransparencyDocument,
} from './previewProfile/transparencyModel';
export type {
  PreviewFilm,
  PreviewModel,
  PreviewCampaign,
  PreviewSocialLink,
  PreviewProgram,
  PreviewEvent,
  GivingStatus,
  PurposeLine,
  GivingState,
} from './previewProfile/previewProfileModel';
export {
  buildMapProfileUrl,
  buildNonprofitProfileUrl,
  slugifyOrgName,
  DISCOVERY_PROFILE_QUERY_KEY,
} from './DiscoveryProfileSheet/utils/discoveryProfileRouting';
export { useDiscoveryProfile } from './DiscoveryProfileSheet/hooks/useDiscoveryProfile';
export type { DiscoveryProfileRecord } from './DiscoveryProfileSheet/hooks/fetchDiscoveryProfile';

// ── Theme system ────────────────────────────────────────────────────────────
export {
  resolveOrgTheme,
  parseAppearance,
  DEFAULT_SCRIM,
  SCRIM_MIN,
  SCRIM_MAX,
} from './theme/resolveOrgTheme';
export type { OrgTheme, OrgAppearance } from './theme/resolveOrgTheme';
export { OrgThemeProvider } from './theme/OrgThemeProvider';
export { PlatformLockedRegion } from './theme/PlatformLockedRegion';
export {
  BACKGROUND_PRESETS,
  FONT_PAIRINGS,
  THEME_ACCENTS,
  SELECTABLE_ACCENTS,
  DEFAULT_BACKGROUND_ID,
  DEFAULT_FONT_PAIRING_ID,
  PLATFORM_ACCENT,
  RESERVED_ACCENT_HEX,
  backgroundPresetById,
  fontPairingById,
  accentHexForThemeColor,
} from './theme/appearancePresets';
export type { BackgroundPreset, FontPairing, ThemeAccent } from './theme/appearancePresets';
export {
  relativeLuminance,
  contrastRatio,
  contrastRating,
  averageImageLuminance,
  suggestScrim,
} from './theme/contrast';
