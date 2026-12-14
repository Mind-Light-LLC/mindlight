/**
 * Verification workspace palette, bound to the theme contract.
 *
 * WHAT CHANGED 2026-08-25, and why the old version looked fine. Every value
 * here was a frozen slate literal, and the module was well documented about it:
 * it said the tab "was authored in" a slate ramp and named those values once
 * instead of scattering them. All true, and all of it light-arm only. The tab
 * cannot follow the scene, so in the evening it painted:
 *
 *   VERIFICATION_INK.strong  #0f172a on #14110b   1.05:1   headings, row text
 *   VERIFICATION_ACCENT      #0f766e on #14110b   3.44:1   every teal control
 *   VERIFICATION_HAIRLINE    black at 6% alpha             every divider, gone
 *
 * This is why `workspace_structure_gate.mjs` asks whether a root REFERENCES the
 * theme contract rather than whether a file called `theme.ts` exists. Having a
 * theme module and being themed are different claims, and only the second one
 * is checkable. An earlier draft of that rule checked filenames and would have
 * passed this workspace.
 *
 * THE EXPORTED NAMES ARE UNCHANGED ON PURPOSE. Twelve components read
 * `VERIFICATION_INK.strong` and friends. Keeping the API and changing only what
 * it resolves to re-themes all twelve by cascade, with no per-component diff to
 * review and no chance of missing one.
 *
 * FOUR INK STEPS COLLAPSE TO THREE. The contract ships two text steps plus a
 * `faint`, so `strong`/`label` both resolve to primary ink and `body`/`muted`
 * both resolve to muted. That is the same mapping Events and Donors use, and
 * the consistency is the point: a component author moving between workspaces
 * should find the same concepts under the same names.
 */

import { tint, workspaceAccent } from '@/styles/palette';

/**
 * Workspace accent for the Verification tab (teal), as a MATERIAL TINT.
 *
 * Stays a literal hex because `accentGlass` and `GlassCard` parse it to build
 * the tint, and a low-alpha wash reads on either ground. This is not the text
 * accent: see `VERIFICATION_INK.accent` below. Every workspace theme that has
 * collapsed those two has shipped a label under the 4.5:1 floor in one scene.
 *
 * Re-exported from the canonical palette rather than written as a literal since
 * 2026-08-10. It was `#0d9488`, which measures 54.7 from the Programs accent
 * against a required 60, so the two workspaces were not tellable apart; it is
 * teal-700 now. Importing means the next move of this accent cannot leave this
 * file behind, which is exactly what happened when the design manifest grew to
 * twelve workspaces and nothing here changed.
 */
export const VERIFICATION_ACCENT: string = workspaceAccent.verification;

/** Subtle accent border for teal action buttons (matches the prior 0.35 alpha). */
export const VERIFICATION_ACCENT_BORDER = tint(workspaceAccent.verification, 0.35);

/**
 * Amber used for the "current step", gate-off, and unverified status states.
 * A status hue, not an accent: the contract ships it per scene.
 */
export const VERIFICATION_WARN = 'var(--ml-color-warning, #b45309)';

/**
 * The ink ramp, resolved through the contract. Fallbacks are the previous
 * literals exactly, so a component rendered outside the scene layer (a test
 * harness, a storybook) looks the way it always did.
 */
export const VERIFICATION_INK = {
  /** Primary heading / row text. */
  strong: 'var(--ml-color-text-primary, #0f172a)',
  /** Secondary list / reason text. */
  body: 'var(--ml-color-text-muted, #475569)',
  /** Toggle label text. Primary weight: a control label is not secondary copy. */
  label: 'var(--ml-color-text-primary, #334155)',
  /** Tertiary / meta text. */
  muted: 'var(--ml-color-text-muted, #64748b)',
  /**
   * Faintest hint / quiet fallback text. The contract has no fourth step, so
   * this is muted at reduced alpha, which keeps it tied to the scene rather
   * than reintroducing a literal grey.
   */
  faint: 'color-mix(in srgb, var(--ml-color-text-muted, #94a3b8) 55%, transparent)',
  /**
   * The teal accent as TEXT and icon ink, contrast-corrected per scene through
   * `--ml-accent-verification`. Teal-700 itself measures 3.44:1 on the evening
   * ground, so the dark arm is a lifted `#61b9af`.
   */
  accent: 'var(--ml-accent-verification, #0f766e)',
  /** Soft accent fill: selected rows, chips, icon plates. */
  accentSoft: 'var(--ml-accent-verification-soft, rgba(15, 118, 110, 0.1))',
  /**
   * Label ink ON a solid `accent` fill, which is not the same as `strong`.
   * Text tokens track the GROUND; this tracks the ACCENT. White reads 5.47:1
   * on teal-700 and 2.32:1 on the lifted evening arm, so a hardcoded `#fff`
   * here is a coin flip that lands wrong at night.
   */
  onAccent: 'var(--ml-accent-verification-ink, #ffffff)',
} as const;

/**
 * Inactive toggle track. A filled shape rather than text, so it takes the
 * strong border token: `#cbd5e1` is a visible track on paper and invisible on
 * the evening ground.
 */
export const VERIFICATION_TRACK_OFF = 'var(--ml-color-border-strong, #cbd5e1)';

/**
 * Hairline divider.
 *
 * This was `rgba(15, 23, 42, 0.06)`, and it is the exact failure the Events
 * token module was written to name: a border cannot be "black at low alpha".
 * That is a good hairline on paper and INVISIBLE on a dark ground, so every
 * divider in the checklist and the gate cards simply vanished at night.
 */
export const VERIFICATION_HAIRLINE = 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.06))';

/** Error text for inline action failures. A status hue; the contract ships both arms. */
export const VERIFICATION_ERROR = 'var(--ml-color-danger, #b91c1c)';

/**
 * Documented semantic exceptions, which stay literals and say why.
 *
 * `STRIPE_BRAND` is mandated by Stripe brand guidance and is not ours to
 * recolour. The dark records panel tokens (`RECORDS_BACKDROP`, `RECORDS_THEME`)
 * left with `WorldView` on 2026-09-01 (cell D0.3); nothing else painted them.
 */
/** Stripe brand color for the "Connect with Stripe" button (brand requirement). */
export const STRIPE_BRAND = '#635BFF';

/**
 * Data attributes the Verification workspace root sets, matching every other
 * workspace. `data-dashboard-warm-paper` resolves the warm-paper tokens even
 * with no ancestor; `data-scene-native` opts the subtree into the scene
 * palette, which is what makes the whole tree above re-theme by cascade.
 */
export const VERIFICATION_ROOT_PROPS = {
  'data-dashboard-warm-paper': 'true',
  'data-scene-native': 'true',
} as const;
