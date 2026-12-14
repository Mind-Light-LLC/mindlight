/**
 * Pure map from a program `category` string to a Lucide glyph and a default
 * gradient stop, with a safe default for unknown or empty categories.
 *
 * Kept out of `ProgramCoverImage` so the component stays small and the table is
 * testable in isolation. The category set mirrors `CATEGORY_OPTIONS` in the
 * program wizard (`ProgramWizard/components/constants.ts`); any value outside it
 * (including null, empty, or junk) resolves to the neutral default so the
 * fallback never crashes and never yields an undefined icon.
 *
 * The gradient stops are placeholder hues for the no-photo glyph tile only; they
 * are not a decorative-green expansion and carry no ranking or status meaning.
 * The emerald Programs accent is supplied by the caller, not encoded here, so a
 * designer can tune this palette without touching the accent.
 */
import {
  GraduationCap,
  HeartPulse,
  Building2,
  Leaf,
  Palette,
  Utensils,
  Home,
  Megaphone,
  Baby,
  Briefcase,
  Layers,
  type LucideIcon,
} from 'lucide-react';

export interface ProgramCategoryGlyph {
  /** Lucide icon component for the category. */
  Icon: LucideIcon;
  /** Placeholder gradient stop (a bare hex) used when the program has no `color`. */
  stop: string;
}

/** Neutral default for unknown, empty, or malformed categories. */
const DEFAULT_GLYPH: ProgramCategoryGlyph = { Icon: Layers, stop: '#64748b' };

const GLYPHS: Record<string, ProgramCategoryGlyph> = {
  education: { Icon: GraduationCap, stop: '#3b82f6' },
  health: { Icon: HeartPulse, stop: '#8b5cf6' },
  community: { Icon: Building2, stop: '#0891b2' },
  environment: { Icon: Leaf, stop: '#10b981' },
  arts: { Icon: Palette, stop: '#ec4899' },
  food: { Icon: Utensils, stop: '#f59e0b' },
  housing: { Icon: Home, stop: '#d97706' },
  advocacy: { Icon: Megaphone, stop: '#ef4444' },
  youth: { Icon: Baby, stop: '#06b6d4' },
  workforce: { Icon: Briefcase, stop: '#7c3aed' },
  other: DEFAULT_GLYPH,
};

/**
 * Resolve a category string to its glyph and default gradient stop.
 *
 * @param category the program `category`; null/empty/unknown returns the default.
 * @returns a glyph descriptor; never throws, never returns undefined.
 */
export function programCategoryGlyph(category: string | null | undefined): ProgramCategoryGlyph {
  if (typeof category !== 'string') return DEFAULT_GLYPH;
  const key = category.trim().toLowerCase();
  if (!key) return DEFAULT_GLYPH;
  return GLYPHS[key] ?? DEFAULT_GLYPH;
}

/**
 * Whether the category is one of the wizard's known values (excluding the
 * neutral "other"), so callers can distinguish "matched a real category" from
 * "fell back to the default glyph".
 */
export function isKnownProgramCategory(category: string | null | undefined): boolean {
  if (typeof category !== 'string') return false;
  const key = category.trim().toLowerCase();
  return key !== 'other' && key in GLYPHS;
}
