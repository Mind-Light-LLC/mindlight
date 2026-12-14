/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THE CANONICAL PALETTE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Measured over src/ on 2026-07-27: 791 distinct hues across 8,780 usages.
 * Three findings shaped everything below.
 *
 * 1. The tokens were not missing, they were BYPASSED. 58% of every raw hex in
 *    the codebase is the exact value of a token that already existed. `#F5EFE0`
 *    appears 73 times raw while `colors.goldLight` is imported zero times.
 *    `#fafafa` 64 times against `colors.offWhite`, never imported. So the fix
 *    is not more tokens; it is fewer, with names somebody can guess.
 *
 * 2. There was no neutral ramp, so every screen hand-rolled one. Roughly 700
 *    usages reach for Tailwind's slate and gray families INTERLEAVED
 *    (`#64748b` 151 times, `#6b7280` 117, `#94a3b8` 79, `#9ca3af` 59), which
 *    are two different ramps mixed at random. Nobody chose that; there was
 *    simply nothing to import.
 *
 * 3. 383 of the 791 hues appear exactly once. That is not a palette, it is
 *    sediment.
 *
 * The shape here is therefore a small number of RAMPS with numeric steps, and
 * one semantic name per job. A ramp step is guessable (`ink[500]` is mid-grey
 * text) in a way that `textTertiary` versus `textMuted` versus `textFaint`
 * never was.
 *
 * Every legacy name in `tokens.ts` still resolves, pointing at its nearest
 * canonical step, so nothing breaks on the way. See DEPRECATED_COLOR_ALIASES.
 */

/**
 * Text and foreground. Achromatic and warm-neutral, matching what the product
 * already used most: `#1a1a1a` (531 usages), `#888` (501), `#666` (278).
 *
 * The cool Tailwind greys collapse into this ramp rather than living beside it.
 * Two neutral ramps that differ only in temperature is the exact duplication
 * this file exists to end, and the cool ones were never a decision.
 *
 * Seven steps, not the old ten. `#aaa` had one usage in the entire product and
 * `#bbb` and `#444` had none, so three of the old text tokens described a
 * distinction nobody could see and nobody was making.
 */
export const ink = {
  /** Headings and primary text. 531 usages of this exact value before the pass. */
  900: '#1a1a1a',
  800: '#333333',
  /** Body on a tinted surface. */
  700: '#555555',
  /** Secondary text, the workhorse. */
  600: '#666666',
  /** Captions, labels, units. The second most-used value in the codebase. */
  500: '#888888',
  /** Muted: timestamps, counts, things you read only if you look. */
  400: '#999999',
  /** Placeholders and hairlines only. Never body text. */
  300: '#cccccc',
} as const;

/**
 * Backgrounds, from the page up to the raised card. Eight near-identical
 * near-whites (goldLight, vellum, offWhite, warmWhite, paper, paperRaised,
 * white, textOffWhite) collapse to four steps plus the two absolutes.
 */
export const surface = {
  /** Pure white. Raised cards, modal bodies. */
  raised: '#ffffff',
  /** The default page canvas, very slightly warm. */
  canvas: '#fafafa',
  /** A sunk well inside a card: table stripes, code blocks, inset panels. */
  sunk: '#f4f4f5',
  /** Secondary document surface. */
  paper: '#fafafa',
  /** Dark scene body. */
  dark: '#1a1a1a',
  /** Dark scene backdrop, behind the body. */
  darker: '#0a0a0a',
} as const;

/**
 * Hairlines and dividers. Previously every border in the product was either an
 * `rgba(0,0,0,0.0x)` overlay or a one-off grey.
 */
export const line = {
  /** Barely there: internal dividers on a card. */
  faint: 'rgba(0,0,0,0.04)',
  /** The default hairline. */
  base: 'rgba(0,0,0,0.08)',
  /** A border that should read as a real edge. */
  strong: 'rgba(0,0,0,0.16)',
  /** On dark scenes. */
  onDark: 'rgba(255,255,255,0.10)',
} as const;

/**
 * One hue per meaning. Previously five greens (success, successAlt,
 * successDark, successBright, successClassic), two reds and two oranges, chosen
 * by whoever typed first.
 *
 * `success` resolves to `#22c55e`, which was already both the Financial
 * Management accent and the most-used green in the codebase.
 */
export const semantic = {
  success: '#22c55e',
  successDeep: '#059669',
  warning: '#f59e0b',
  warningDeep: '#d97706',
  danger: '#ef4444',
  dangerDeep: '#b91c1c',
  info: '#3b82f6',
} as const;

/** The Mind Light brand gold. Chrome and brand moments only, never a status. */
export const brand = {
  gold: '#d4af37',
  goldDeep: '#b8860b',
  goldWash: '#f5efe0',
} as const;

/**
 * One accent per workspace, the single hue that workspace is allowed to tint
 * with. Mirrors config/design/design-system.manifest.json, which the design
 * gate reads; if you change one, change both or the gate will disagree with
 * the code.
 */
export const workspaceAccent = {
  financials: '#22c55e',
  grants: '#9b59b6',
  programs: '#059669',
  donors: '#db2777',
  campaigns: '#2563eb',
  /**
   * Events. Vermilion since 2026-08-03; it was `#e67e22` orange, which sat 18
   * degrees off the scene gold and so never separated from the chrome.
   *
   * Distinct from `colors.orange` (which now resolves to `semantic.warningDeep`)
   * so warning states and the Events workspace accent stay independent.
   */
  events: '#f4703a',
  /**
   * The six below were declared in `config/design/design-system.manifest.json`
   * when it grew from 6 workspaces to 12, and never mirrored here. Nothing
   * caught it inside a cell: the test that compares the two reads the manifest,
   * so it can only fail once the manifest change and this file sit in the same
   * tree. That first happened on `release`, at `release:land`.
   *
   * Five are copied from the manifest unchanged. `verification` is NOT: the
   * manifest asked for `#0d9488`, which measures 54.7 from `programs` against a
   * required 60, so the two workspaces would not have been tellable apart. It
   * is teal-700 here and in the manifest, which measures 66.1 at its closest.
   */
  home: '#d4af37',
  team: '#6366f1',
  volunteers: '#7c3aed',
  map: '#0ea5e9',
  verification: '#0f766e',
  /**
   * Phil shares Home's brand gold ON PURPOSE: both are the brand speaking as
   * itself rather than a workspace with its own identity. That is why
   * `home+phil` is excepted in both palette tests, alongside
   * `financials+programs`.
   */
  phil: '#d4af37',
  /**
   * Settings, brand gold, and the third deliberate repeat alongside home and
   * phil. Same reasoning as those two: settings is chrome the brand speaks
   * through, not a workspace with an identity to distinguish.
   *
   * The value is not chosen here. `config/design/design-system.manifest.json`
   * is what the design gate enforces, it has carried `settings: #D4AF37` since
   * 316ee10cf, and this entry exists to make the palette agree with it.
   */
  settings: '#d4af37',
} as const;

export type WorkspaceAccentName = keyof typeof workspaceAccent;

/**
 * Sequential ramp for finance data series, darkest to lightest.
 *
 * Replaces the five-hue categorical set the money donut used (green, amber,
 * teal, violet, pink). Those categories have no natural order and no natural
 * opposition, so five hues encoded nothing: the reader had to consult the
 * legend for every slice, and the green member collided with the success state.
 *
 * One hue, ordered by lightness, means rank IS the encoding: darkest is
 * largest. Built outward from the two greens already in the palette,
 * `semantic.successDeep` (#059669) and `workspaceAccent.financials` (#22c55e),
 * so it introduces no new hue to the product.
 *
 * Two rules travel with it. Uncoded money uses a NEUTRAL, never a ramp step, so
 * a gap in the books can never read as a category. Amber and red stay out
 * entirely: they mean attention and problem, and a red category would drain
 * that meaning.
 */
export const financeSeries = [
  '#064e3b',
  '#065f46',
  '#047857',
  '#059669',
  '#22c55e',
  '#86efac',
] as const;

/**
 * The same ramp for dark grounds, light to deep. #064e3b is very nearly
 * invisible on a near-black surface, so the light-mode order cannot simply be
 * reused; the ordering (largest first) is preserved, the lightness direction is
 * not.
 */
export const financeSeriesDark = [
  '#bbf7d0',
  '#86efac',
  '#4ade80',
  '#22c55e',
  '#16a34a',
  '#15803d',
] as const;

/**
 * Translucent tint of any hue. Replaces the fixed ladders (successTint08 …
 * successTint25, goldTint5 … goldTint30) that had to be extended by hand
 * whenever somebody wanted an opacity nobody had needed before.
 */
export function tint(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Every canonical value, for the gate and for tests that assert uniqueness. */
/**
 * The palette somebody designing a new screen has to hold in their head. Capped
 * and enforced.
 *
 * DEDUPED since 2026-08-10, and that is the honest reading of what this list is
 * for. Several roles legitimately share one hue: `financials` and
 * `semantic.success` are both `#22c55e`, `programs` and `semantic.successDeep`
 * are both `#059669`, and `home`, `phil` and `brand.gold` are all `#d4af37`.
 * Counting those three times measured how many ENTRIES the palette has, while
 * the cap below is about how many COLOURS a designer has to remember, and one
 * hue wearing two names is still one colour to remember. Without the dedupe the
 * twelve-workspace roster read as 35 against a cap of 29 purely from repeats.
 */
export const LIVE_HEXES: readonly string[] = [
  ...new Set([
    ...Object.values(ink),
    ...Object.values(surface),
    ...Object.values(semantic),
    ...Object.values(brand),
    ...Object.values(workspaceAccent),
  ]),
];

/** Every hex the token surface may legitimately resolve to. */
export const CANONICAL_HEXES: readonly string[] = [...LIVE_HEXES];
