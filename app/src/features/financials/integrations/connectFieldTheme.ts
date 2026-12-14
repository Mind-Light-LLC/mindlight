/**
 * The palette for a credential form. One palette, because every connect card is
 * now white in every theme, by decision (2026-08-17) rather than by accident.
 *
 * **Why this is literal instead of tokenized, which normally would be the bug.**
 * `Modal`'s `default` variant paints `background: '#ffffff'` and
 * `color: '#1a1a1a'` from `modalStyles.ts`, unconditionally, in every theme. That
 * card does not follow the theme arm, and `LGLConnect` now paints its own card the
 * same way on purpose. So a value inside these forms that resolves through a theme
 * arm is a value chosen for one arm rendered on a surface pinned to the other.
 *
 * That is exactly what shipped. The fields filled themselves from
 * `FINANCIAL_NEUTRAL_SURFACE.background`, which is `var(--ml-glass-surface-bg)`,
 * and in the evening arm that resolves to `rgba(40, 34, 22, 0.5)`. Fifty percent
 * dark brown over a hardcoded white card composites to a flat mid grey, near
 * #918d84. Then:
 *
 *   - the label used `--ml-color-text-muted`, which in that same arm is a LIGHT
 *     warm grey, so "ORGANIZATION ID" and "API KEY" were pale text on white;
 *   - the leading key icon was drawn in `--ml-color-border-subtle`, an 8%-alpha
 *     hairline colour, so it was effectively invisible;
 *   - the placeholder was never given a colour, leaving the browser's own light
 *     grey sitting on that mid grey fill;
 *   - the disabled submit button took the same fill and the same muted ink, which
 *     is where "Connect Neon CRM" stopped being readable at all.
 *
 * Every one of those is one mistake repeated. Pinning the card is what makes the
 * literals below correct rather than lazy: they are card-relative, and the card is
 * a known constant. `src/components/ui/Input.tsx` already does exactly this
 * (`#fff` fill, `#111827` ink, `#374151` label), so this is the house pattern for
 * a form on the light card, not a new exception.
 *
 * This file previously also carried a `THEMED_CARD` palette, for when `LGLConnect`
 * rendered on glass. That card is white now, so the second palette had no caller
 * and was deleted rather than left as a plausible-looking choice for the next
 * person to reach for.
 */

export interface ConnectPalette {
  /** The card itself, for a form that paints its own rather than sitting in a Modal. */
  cardFill: string;
  cardBorder: string;
  /** Ink for a heading on the card. */
  headingInk: string;
  /** Ink for a field label. Reads as a label, and is legible on the card. */
  labelInk: string;
  /** Ink for what the person types. */
  ink: string;
  /** Ink for a hint, a step, or a caption. */
  mutedInk: string;
  /** Leading icon inside a field. Visible, still quieter than the value. */
  iconInk: string;
  /** Field fill, so the field reads as inset against the card. */
  fieldFill: string;
  /** Field hairline at rest. */
  fieldBorder: string;
  /** Class carrying the `::placeholder` colour. Inline styles cannot reach it. */
  fieldClass: string;
  /** Fill and ink for a submit button that cannot be pressed yet. */
  disabledFill: string;
  disabledInk: string;
  /** The walkthrough panel and its step chips. */
  panelFill: string;
  panelBorder: string;
  stepInk: string;
  pathFill: string;
  pathInk: string;
  /**
   * Status ink for the rejected-key alert and the encryption note.
   *
   * Ink differs per card, for the same reason everything else here does:
   * `--ml-color-danger` is `#c0392b` in the day arm and `#f08a80`, a light salmon,
   * in the evening one, so on a card pinned white it washes out.
   */
  dangerInk: string;
  successInk: string;
}

/**
 * The translucent status tints, shared by both palettes.
 *
 * These are the one set of values that does NOT need a per-card answer: a 6%-alpha
 * fill composites over whatever card is behind it, so it tints a white card and a
 * glass card correctly without knowing which it is on. Measured over both, the
 * notice text lands between 4.46:1 and 6.38:1.
 *
 * They are literals rather than `var(--ml-color-danger-bg, ...)`, which is what the
 * code here used to say, because **that token does not exist**. Neither does
 * `--ml-color-danger-border`, `--ml-color-success-bg`, or `--ml-color-success-border`.
 * Every one of those always fell through to its fallback, so the `var()` was a
 * claim about theming that nothing behind it honoured.
 */
export const STATUS_TINTS = {
  dangerFill: 'rgba(220, 38, 38, 0.06)',
  dangerBorder: 'rgba(220, 38, 38, 0.2)',
  successFill: 'rgba(34, 197, 94, 0.05)',
  successBorder: 'rgba(34, 197, 94, 0.2)',
} as const;

/** Hairline and ring colour while a field is focused. Same in both palettes. */
export const FIELD_BORDER_FOCUS = '#22c55e';

/** The one palette. Every connect card is white, in every theme. */
export const LIGHT_CARD: ConnectPalette = {
  // Matches `modalStyles.ts` VARIANTS.default byte for byte, so a form that paints
  // its own card is indistinguishable from one the Modal painted.
  cardFill: '#ffffff',
  cardBorder: '#e8eaee',
  headingInk: '#1a1a1a',
  labelInk: '#4b5563',
  ink: '#111827',
  mutedInk: '#6b7280',
  iconInk: '#9ca3af',
  fieldFill: '#f9fafb',
  fieldBorder: '#e5e7eb',
  fieldClass: 'ml-connect-field',
  disabledFill: '#eef0f2',
  // Measured, not eyeballed: #6b7280 on this fill is 4.23:1, which is under AA,
  // and this is the control the person quoted as unreadable. This is 5.3:1.
  disabledInk: '#5b6472',
  panelFill: '#f6f7f9',
  panelBorder: '#e8eaee',
  stepInk: '#374151',
  pathFill: '#eceff3',
  pathInk: '#4b5563',
  dangerInk: '#dc2626',
  successInk: '#16a34a',
};
