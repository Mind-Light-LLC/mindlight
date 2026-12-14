import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { colors } from '@styles/tokens';

/** Primary accent for Financial Management and Phil Financials mode (icons, progress fill, active labels). */
export const FINANCIAL_TAB_ACCENT = colors.financialManagementAccent;

/** Scene-safe materials for Finance cards, accented cards, and modal layers. */
export const FINANCIAL_NEUTRAL_SURFACE = neutralGlass('surface');
export const FINANCIAL_ACCENT_SURFACE = accentGlass(FINANCIAL_TAB_ACCENT, 'surface');
export const FINANCIAL_OVERLAY_SURFACE = neutralGlass('overlay');
