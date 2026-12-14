/**
 * Theme-contract bindings for the Donors workspace.
 *
 * WHY THIS FILE EXISTS. The Today worklist painted its cards with
 * `--ml-color-surface-subtle`, a token defined nowhere in the repo, so the
 * light `#fafaf8` fallback won in every scene and every attention card stayed
 * an opaque white plate on the evening ground, while the donor names on it
 * followed the scene to near-white (#f4f0e4) at roughly 1.1:1. The rest of the
 * feature carried frozen light-arm literals (#333 body ink, #fafaf8 plates,
 * black-alpha hairlines) with the same failure mode. Events hit exactly this
 * and fixed it with a binding file (`src/styles/eventWorkspaceTokens.ts`);
 * this is the same fix in the donors accent.
 *
 * TWO ACCENT VALUES, ON PURPOSE. `DONORS_ACCENT` (donorsAccent.ts) stays the
 * rail-chrome literal because `accentGlass` and `GlassCard` parse it as a hex
 * to build the material tint, and a tint at low alpha reads on either ground.
 * `DONOR_WORKSPACE_TOKENS.accent` is the TEXT and icon accent and resolves
 * through `--ml-accent-donors`, which has a light arm (#be185d, 5.6:1 on warm
 * paper) and a dark arm (#f472b6, 7.1:1 on the evening ground). Text needs the
 * split; a tint does not. Do not collapse them back into one.
 */

/**
 * Token bindings: CSS variable references with literal fallbacks, so a surface
 * rendered outside the scene layer (a portal, a test harness) still gets a sane
 * value instead of an empty string.
 */
export const DONOR_WORKSPACE_TOKENS = {
  /** Primary text (ink). Near-black on paper, near-white at night. */
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  /** Secondary and tertiary text, labels, captions, context lines. */
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  /**
   * Placeholder ink and empty-state glyphs. The contract has no third text
   * step, so this is muted at reduced alpha via `color-mix`, which keeps it
   * tied to the scene rather than reintroducing a literal grey.
   */
  faint: 'color-mix(in srgb, var(--ml-color-text-muted, #6b6a64) 55%, transparent)',
  /** A hairline-weight wash of ink, for inset wells and table stripes. */
  inkWash: 'color-mix(in srgb, var(--ml-color-text-primary, #1a1a17) 4%, transparent)',
  /** Raised content cards; flips to dark glass with the scene. */
  card: 'var(--ml-color-surface-card, #ffffff)',
  /** A quiet step off the canvas, for wells and preset pills. */
  bgSurface: 'var(--ml-color-bg-surface, #f6f5f1)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  borderStrong: 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))',
  /** Wayfinding accent as TEXT and icons. Contrast-corrected per scene. */
  accent: 'var(--ml-accent-donors, #be185d)',
  /** Soft accent fill: selected pills, chips, icon plates. */
  accentSoft: 'var(--ml-accent-donors-soft, rgba(190, 24, 93, 0.08))',
  /** Status hues, scene-lifted (never the frozen palette greens/reds). */
  success: 'var(--ml-color-success, #3a7d44)',
  warning: 'var(--ml-color-warning, #b7791f)',
  danger: 'var(--ml-color-danger, #c0392b)',
  /** Phil's gold, as ink. The gold band itself stays the Phil kit's job. */
  gold: 'var(--ml-color-accent-gold, #92702c)',
  goldSoft: 'var(--ml-color-accent-gold-soft, rgba(146, 112, 44, 0.12))',
} as const;

/** Text on an accent-filled control reads white in both scenes. */
export const ON_ACCENT = '#ffffff';
