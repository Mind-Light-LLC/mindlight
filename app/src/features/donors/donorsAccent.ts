import { DASHBOARD_TAB_ACCENTS } from '@features/phil';

/**
 * The Donors workspace primary color (rose), sourced from the shared tab
 * accent map so the rail pill, chrome header, tab nav, and in-tab CTAs all
 * agree. Fallback matches DASHBOARD_TAB_ACCENTS['donors'].
 *
 * TINTS ONLY. This literal is for `accentGlass` / `GlassCard` material tints
 * and low-alpha washes, which read on either scene ground. As TEXT or icon ink
 * it measures ~3:1 on the evening ground, under the 4.5:1 floor; ink goes
 * through `DONOR_WORKSPACE_TOKENS.accent` (donorWorkspaceTokens.ts), which is
 * contrast-corrected per scene. Same two-accent doctrine as Events.
 */
export const DONORS_ACCENT = DASHBOARD_TAB_ACCENTS?.['donors'] ?? '#db2777';

/** Tinted backgrounds/borders for secondary buttons in the donors accent. */
export const DONORS_ACCENT_SOFT_BG = 'rgba(219, 39, 119, 0.06)';
export const DONORS_ACCENT_SOFT_BORDER = 'rgba(219, 39, 119, 0.22)';
