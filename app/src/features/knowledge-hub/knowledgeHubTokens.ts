/**
 * Token + provenance bindings for the Organizational Knowledge Hub.
 *
 * Ported from the retired Phil memory console (`philMemoryTokens.ts` +
 * `philMemoryModalStyles.ts`). The chrome is now the shared `Modal` +
 * `LiquidTabs`; these warm-paper tokens survive only as card-level styling
 * inside the tabs. Base stays warm paper; the accent is gold applied as a
 * tint via `accentGlass`, never as an accent-colored background.
 *
 * Do NOT hardcode hex in hub components. The only literal colors in code are
 * the documented accent and the semantic provenance / action constants below.
 */
import type { CSSProperties } from 'react';

import { neutralGlass } from '@styles/accentGlass';
import { brand, semantic, tint, workspaceAccent } from '@styles/palette';
import type { GlassTier } from '@styles/tokens.glass';
import { colors, radius, shadows, typography, zIndex } from '@styles/tokens';

/** The hub accent (gold). Single accent source for this tree. Tint only, never a fill. */
export const HUB_ACCENT = colors.gold;

/**
 * AA-safe accent for text and the LiquidTabs active state: the codebase's
 * on-paper bronze (#8B6C2F), NOT the raw brand gold, which fails 4.5:1 on white.
 */
export const HUB_ACCENT_ACCESSIBLE = '#8B6C2F';

/**
 * Token bindings (CSS variable references with warm-paper literal fallbacks).
 * Text/wayfinding gold uses the accessible on-paper gold var, so gold text on
 * paper meets contrast.
 */
export const HUB_TOKENS = {
  font: typography.family,
  /** Editorial serif (Fraunces) for the hub + section headings. */
  serif: typography.serif,
  /** Page canvas (paper in light, ink in dark). */
  bgApp: 'var(--ml-color-bg-app, #fcfcfa)',
  /** A quiet step off the canvas. */
  bgSurface: 'var(--ml-color-bg-surface, #f6f5f1)',
  /** Raised content cards. Theme-aware so dark mode is not stuck on white. */
  card: 'var(--ml-hub-card, #ffffff)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  borderStrong: 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))',
  /** Primary text (ink). */
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  /** Muted text. */
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  /** Accessible wayfinding gold on the current canvas. */
  gold: 'var(--ml-color-accent-gold, #8b6c2f)',
  /** Soft accent fill (selected pills, chips). Theme-aware. */
  goldSoft: 'var(--ml-hub-gold-soft, rgba(212, 175, 55, 0.12))',
  /** Hairline under the modal header, theme-aware. */
  headerBorder: 'var(--ml-hub-header-border, rgba(26, 26, 23, 0.08))',
} as const;

/** Re-export the raw scales so hub files import everything from one place. */
export { radius, shadows, zIndex, typography, colors };

/**
 * Semantic styles for the Confirm / Fix / Remove actions. Green stays the
 * success semantic (confirm), red the destructive semantic (remove); the primary
 * action reads in the on-paper gold; secondary reads neutral ink.
 */
export type MemoryActionTone = 'primary' | 'success' | 'danger' | 'neutral';

export const MEMORY_ACTION_STYLES: Record<
  MemoryActionTone,
  { color: string; background: string; border: string }
> = {
  primary: {
    color: 'var(--ml-color-accent-gold, #8b6c2f)',
    background: 'rgba(212, 175, 55, 0.10)',
    border: '1px solid rgba(212, 175, 55, 0.28)',
  },
  success: {
    color: colors.successAlt,
    background: 'rgba(39, 174, 96, 0.10)',
    border: '1px solid rgba(39, 174, 96, 0.26)',
  },
  danger: {
    color: colors.errorAlt,
    background: 'rgba(231, 76, 60, 0.09)',
    border: '1px solid rgba(231, 76, 60, 0.24)',
  },
  neutral: {
    color: colors.textTertiary,
    background: 'rgba(26, 26, 23, 0.05)',
    border: '1px solid rgba(26, 26, 23, 0.12)',
  },
};

/**
 * Provenance is the spine of every fact: did the org tell Phil this, or did Phil
 * infer it? "provided" reads confident (gold); "inferred" reads softer and
 * invites a quick check.
 */
export type MemoryProvenance = 'provided' | 'inferred' | 'unknown';

export interface MemoryProvenanceMeta {
  /** Plain-language label an Executive Director reads at a glance. */
  label: string;
  /** One-line explanation (tooltip / helper). */
  help: string;
  color: string;
  softBg: string;
  border: string;
}

export const PROVENANCE_META: Record<MemoryProvenance, MemoryProvenanceMeta> = {
  provided: {
    label: 'You told Phil',
    help: 'You or a teammate told Phil this directly.',
    color: 'var(--ml-color-accent-gold, #8b6c2f)',
    softBg: 'rgba(212, 175, 55, 0.10)',
    border: 'rgba(212, 175, 55, 0.28)',
  },
  inferred: {
    label: 'Phil inferred this',
    help: 'Phil worked this out from your 990, website, or other public sources. Worth a quick check.',
    color: 'var(--ml-color-text-muted, #6b6a64)',
    softBg: 'rgba(26, 26, 23, 0.05)',
    border: 'rgba(26, 26, 23, 0.14)',
  },
  unknown: {
    label: 'On file',
    help: 'Phil has this noted; the source was not recorded.',
    color: 'var(--ml-color-text-muted, #6b6a64)',
    softBg: 'rgba(26, 26, 23, 0.04)',
    border: 'rgba(26, 26, 23, 0.10)',
  },
};

/** Neutral hub glass (no accent), for surfaces that should stay quiet. */
export function hubNeutralGlass(tier: GlassTier = 'surface'): CSSProperties {
  return neutralGlass(tier);
}

/**
 * The shared card surface for the hub. Solid, theme-token based (not the
 * light-only glass kit) so it reads correctly in BOTH day and night: warm white
 * on paper, a raised ink plate in dark.
 */
export const hubPanelStyle: CSSProperties = {
  background: HUB_TOKENS.card,
  border: `1px solid ${HUB_TOKENS.borderSubtle}`,
  boxShadow: 'var(--ml-shadow-soft, 0 1px 2px rgba(26, 26, 23, 0.05))',
  borderRadius: radius.xl,
  padding: '1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.6rem',
};

/**
 * Section kicker: the small uppercase gold label that leads a section, borrowed
 * from the landing's editorial rhythm. Wayfinding gold, wide tracking.
 */
export const hubKickerStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.62rem',
  fontWeight: typography.bold,
  letterSpacing: '0.09em',
  textTransform: 'uppercase',
  color: HUB_TOKENS.gold,
  fontFamily: typography.family,
};

/**
 * A source / provenance pill. `accent` reads as the confident gold hairline the
 * landing uses for live tool rows; the default is a quiet neutral chip.
 */
export function hubPillStyle(accent = false): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.28rem',
    fontSize: typography.xs,
    fontWeight: typography.bold,
    lineHeight: 1.2,
    color: accent ? HUB_TOKENS.gold : HUB_TOKENS.muted,
    background: accent ? HUB_TOKENS.goldSoft : 'transparent',
    border: `1px solid ${accent ? 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.28))' : HUB_TOKENS.borderSubtle}`,
    borderRadius: radius.pill,
    padding: '0.12rem 0.55rem',
    whiteSpace: 'nowrap',
  };
}

export const hubTextAreaStyle: CSSProperties = {
  width: '100%',
  minHeight: '92px',
  borderRadius: radius.xl,
  border: `1px solid ${HUB_TOKENS.borderSubtle}`,
  background: HUB_TOKENS.card,
  padding: '0.85rem 0.95rem',
  fontSize: typography.base,
  color: HUB_TOKENS.ink,
  fontFamily: typography.family,
  resize: 'vertical',
  outline: 'none',
  lineHeight: typography.loose,
};

/** The hub's day/night choice, local to the modal. */
export type HubThemeMode = 'light' | 'dark';

/**
 * The data attribute the hub root sets so the theme-aware hub tokens resolve.
 * Drives the `[data-knowledge-hub='light'|'dark']` contract in
 * `theme-contract.css`; the value is the current day/night choice.
 */
export function hubRootProps(mode: HubThemeMode) {
  return { 'data-knowledge-hub': mode } as const;
}

export interface HubDomainTone {
  readonly color: string;
  readonly bg: string;
  readonly border: string;
  readonly accent: string;
}

function makeTone(color: string, accent = color): HubDomainTone {
  return {
    color,
    bg: tint(accent, 0.11),
    border: tint(accent, 0.27),
    accent,
  };
}

const DOMAIN_TONES: Record<string, HubDomainTone> = {
  programs: makeTone(workspaceAccent.programs),
  program: makeTone(workspaceAccent.programs),
  people: makeTone(workspaceAccent.team),
  team: makeTone(workspaceAccent.team),
  person: makeTone(workspaceAccent.team),
  funding: makeTone(semantic.successDeep, workspaceAccent.financials),
  finances: makeTone(semantic.successDeep, workspaceAccent.financials),
  grants: makeTone(workspaceAccent.grants),
  grant: makeTone(workspaceAccent.grants),
  donors: makeTone(workspaceAccent.donors),
  community: makeTone(workspaceAccent.donors),
  impact: makeTone(workspaceAccent.verification),
  audit: makeTone(workspaceAccent.verification),
  working: makeTone(workspaceAccent.volunteers),
  memory: makeTone(workspaceAccent.volunteers),
  memories: makeTone(workspaceAccent.volunteers),
  note: makeTone(workspaceAccent.volunteers),
  documents: makeTone(semantic.info),
  document: makeTone(semantic.info),
  file: makeTone(semantic.info),
  everything: makeTone(workspaceAccent.campaigns),
};

const DEFAULT_DOMAIN_TONE: HubDomainTone = {
  color: HUB_TOKENS.gold,
  bg: HUB_TOKENS.goldSoft,
  border: tint(brand.gold, 0.28),
  accent: brand.gold,
};

export function getHubDomainTone(domainKey: string | null | undefined): HubDomainTone {
  if (!domainKey) return DEFAULT_DOMAIN_TONE;
  return DOMAIN_TONES[domainKey.toLowerCase().trim()] ?? DEFAULT_DOMAIN_TONE;
}
