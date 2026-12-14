/**
 * Per-program visual identity: a deterministic brand ramp (gradient) plus a
 * type-specific glyph, so every program tile reads as its own brand even with
 * no cover image and no explicit color.
 *
 * Resolution rules (pure, never throws):
 * - Icon: an explicit `iconId` the org picked wins outright. Otherwise keyword
 *   inference on the program name (+ the wizard's "Other" free-text) wins
 *   because it is the most specific signal; the broad wizard category glyph is
 *   the fallback; the neutral Layers glyph is the floor. Rule order in NAME_GLYPH_RULES is deliberate: concrete program
 *   types (food, mentoring) are matched before seasonal or generic words.
 * - Background: an explicit program `color` always wins (a full gradient
 *   string is used as-is; a bare hex becomes a two-stop ramp into this
 *   program's bright stop). Otherwise the ramp is picked deterministically by
 *   hashing the normalized program name (id as fallback), so a program keeps
 *   one shade everywhere it appears (directory card, workspace hero) and
 *   across visits, and a freshly generated program gets a stable marker with
 *   zero extra writes or migrations.
 */
import {
  Backpack,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Dumbbell,
  Globe,
  GraduationCap,
  HandHeart,
  Handshake,
  Home,
  Laptop,
  Megaphone,
  Music,
  Palette,
  PiggyBank,
  Shield,
  Sprout,
  Stethoscope,
  Sun,
  Tent,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { isKnownProgramCategory, programCategoryGlyph } from './programCategoryGlyph';
import { programIconById, programIconIdFor } from './programIconCatalog';

export interface ProgramVisualIdentityInput {
  programId?: string | null;
  name?: string | null;
  category?: string | null;
  categoryOther?: string | null;
  /** Explicit program brand color: a CSS gradient string, a bare hex, or junk. */
  color?: string | null;
  /**
   * An explicit glyph chosen by the org, as a `programIconCatalog` id. Wins over
   * every inference below it. Absent or unknown falls back to inference, so a
   * stored id that is later retired degrades to the old behaviour rather than
   * rendering nothing.
   */
  iconId?: string | null;
}

export interface ProgramVisualIdentity {
  Icon: LucideIcon;
  /**
   * The catalog id of the glyph that was resolved, whatever picked it. The
   * cover picker shows this as what "Auto" currently means, so a person can see
   * the mark their category implies before deciding to disagree with it.
   */
  iconId: string | null;
  /** Full CSS background for the tile (always a valid gradient string). */
  background: string;
  /** Which brand ramp was chosen (stable per program); exposed for tests. */
  rampIndex: number;
}

/**
 * The brand palette: dark-to-bright ramps of one hue each, tuned so the white
 * glyph stays legible on every ramp. Order matters only for hash stability;
 * changing it reshuffles every program's assigned shade.
 */
export const PROGRAM_BRAND_RAMPS: ReadonlyArray<readonly [string, string]> = [
  ['#065f46', '#10b981'], // emerald
  ['#0c4a6e', '#0ea5e9'], // sky
  ['#134e4a', '#14b8a6'], // deep teal
  ['#3f6212', '#84cc16'], // moss
  ['#312e81', '#6366f1'], // indigo
  ['#92400e', '#f59e0b'], // amber gold
  ['#881337', '#fb7185'], // rose
  ['#1e3a8a', '#3b82f6'], // ocean blue
  ['#5b21b6', '#8b5cf6'], // violet
  ['#9d174d', '#ec4899'], // magenta
  ['#9a3412', '#f97316'], // ember orange
  ['#155e75', '#06b6d4'], // cyan
];

/** Ordered inference table: first matching pattern wins. */
const NAME_GLYPH_RULES: ReadonlyArray<readonly [RegExp, LucideIcon]> = [
  [/\b(food|meal|pantry|nutrition|hunger|kitchen)/i, Utensils],
  [/\bmentor/i, Handshake],
  [/\bafter[\s-]?school\b/i, Backpack],
  [/\b(college|university|scholar)/i, GraduationCap],
  [/\b(counsel|therap|mental)/i, Brain],
  [/\b(wellness|well[\s-]?being|spiritual|mindful)/i, HandHeart],
  [/\b(camp(s|ing)?|outdoor|retreat|hik(e|ing))\b/i, Tent],
  [/\b(summer|vacation)/i, Sun],
  [/\b(tutor|literacy|reading|book)/i, BookOpen],
  [/\b(sport|athletic|fitness|exercise|soccer|basketball)/i, Dumbbell],
  [/\b(music|choir|band|orchestra)/i, Music],
  [/\b(arts?|paint|mural|theater|theatre|creative)\b/i, Palette],
  [/\b(housing|shelter|homeless)/i, Home],
  [/\b(garden|environment|climate|conservation|tree)/i, Sprout],
  [/\b(job|career|workforce|employ)/i, Briefcase],
  [/\b(tech|coding|computer|stem|robot)/i, Laptop],
  [/\b(health|clinic|medical|dental)/i, Stethoscope],
  [/\b(youth|kids|children|teen)/i, Users],
  [/\b(advocacy|justice|rights|civic|voter)/i, Megaphone],
  [/\b(financ|saving|bank|budget)/i, PiggyBank],
  [/\b(safety|security|protect)/i, Shield],
  [/\b(global|international|refugee|immigrant)/i, Globe],
  [/\b(community|neighborhood)/i, Building2],
];

/** FNV-1a over the normalized key; stable across sessions and surfaces. */
function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

function isHex(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

function normalizeKey(name: string | null | undefined, programId: string | null | undefined) {
  const fromName = typeof name === 'string' ? name.trim().toLowerCase().replace(/\s+/g, ' ') : '';
  if (fromName) return fromName;
  return typeof programId === 'string' ? programId.trim() : '';
}

function inferGlyphFromText(text: string): LucideIcon | null {
  for (const [pattern, icon] of NAME_GLYPH_RULES) {
    if (pattern.test(text)) return icon;
  }
  return null;
}

/**
 * Resolve a program's visual identity. Pure and defensive: any combination of
 * null/empty/junk inputs yields a valid glyph and a valid gradient.
 */
export function resolveProgramVisualIdentity(
  input: ProgramVisualIdentityInput,
): ProgramVisualIdentity {
  const { programId, name, category, categoryOther, color, iconId } = input;

  const key = normalizeKey(name, programId);
  const rampIndex = key ? fnv1a(key) % PROGRAM_BRAND_RAMPS.length : 0;
  const [rampFrom, rampTo] = PROGRAM_BRAND_RAMPS[rampIndex];

  const inferenceText = [name, categoryOther]
    .filter((part): part is string => typeof part === 'string')
    .join(' ');
  const inferred = inferenceText ? inferGlyphFromText(inferenceText) : null;
  const chosen = programIconById(iconId);
  const Icon =
    chosen?.Icon ??
    inferred ??
    (isKnownProgramCategory(category) ? programCategoryGlyph(category).Icon : null) ??
    programCategoryGlyph(null).Icon;

  let background = `linear-gradient(135deg, ${rampFrom}, ${rampTo})`;
  if (typeof color === 'string') {
    const c = color.trim();
    if (/^(linear|radial|conic)-gradient\(.+\)$/i.test(c)) background = c;
    else if (isHex(c)) background = `linear-gradient(135deg, ${c}, ${rampTo})`;
  }

  return { Icon, iconId: chosen?.id ?? programIconIdFor(Icon), background, rampIndex };
}
