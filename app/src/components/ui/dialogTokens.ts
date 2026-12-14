/**
 * The dialog surface, in one place.
 *
 * `AlertDialog`, `PromptDialog` and `ConfirmDialog` are the same object with
 * three different bodies, and each carried its own private copy of the same
 * values: a `rgba(15, 23, 42, 0.45)` scrim, a `#fff` plate, `#111827` ink,
 * `#6B7280` secondary, and a four-tone table of status hues written out three
 * times. Every one of those is a LIGHT-ARM literal, so all three rendered as a
 * white sheet with near-black text no matter what scene was showing.
 *
 * These are shared components rather than workspace-owned ones, so they bind
 * straight to the theme contract instead of to a workspace theme. Fallbacks are
 * the previous literals exactly, so a dialog rendered outside the scene layer
 * (the marketing site, a test harness) looks the way it always did.
 *
 * A dialog is the OVERLAY tier, `--ml-elev-3`, the top of the elevation ladder.
 * That matters more in the evening than in the morning: on a dark ground a
 * shadow has nothing darker to be, so a modal reads as "in front" only if it is
 * genuinely lighter than the page behind it. Until 2026-08-25 the overlay tier
 * resolved DARKER than the cards it opened over.
 */

/** The shell every dialog paints: scrim, plate, ink, and the field inside it. */
export const DIALOG_SURFACE = {
  /** The backdrop behind the plate. */
  scrim: 'var(--ml-color-scrim, rgba(15, 23, 42, 0.45))',
  /** The plate itself. Overlay tier: the top of the stack. */
  plate: 'var(--ml-glass-overlay-bg-solid, #ffffff)',
  border: 'var(--ml-glass-overlay-border, rgba(15, 23, 42, 0.08))',
  shadow: 'var(--ml-glass-overlay-shadow, 0 24px 80px rgba(15, 23, 42, 0.22))',
  /** Title and body ink. */
  ink: 'var(--ml-color-text-primary, #111827)',
  /** Secondary copy, hints, helper lines. */
  muted: 'var(--ml-color-text-muted, #6B7280)',
  /** The ground of an input inside the dialog, a step DOWN from the plate. */
  field: 'var(--ml-color-surface-muted, rgba(15, 23, 42, 0.04))',
  fieldBorder: 'var(--ml-color-border-strong, rgba(15, 23, 42, 0.14))',
  /** The secondary (cancel) button. */
  quietBg: 'var(--ml-color-surface-card, #ffffff)',
  quietInk: 'var(--ml-color-text-muted, #4B5563)',
  quietBorder: 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.1))',
} as const;

export type DialogTone = 'info' | 'success' | 'warning' | 'danger';

export interface DialogToneStyle {
  /** Icon and emphasis ink. */
  accent: string;
  /** The icon plate behind it. */
  background: string;
  border: string;
  /** Label ink ON a solid `accent` fill. Tracks the accent, not the ground. */
  onAccent: string;
}

/**
 * Status tones, per scene.
 *
 * The literals these replaced were a single light-arm hex each (`#2563EB`,
 * `#16A34A`, `#D4AF37`, `#DC2626`). The theme contract ships every one of them
 * as a pair, lifted toward the light end in the evening so they stay legible on
 * a dark ground, and each with its own label ink for when it is used as a fill.
 * `color-mix` keeps the plate and border tied to whichever arm is showing
 * rather than freezing an alpha of the light one.
 */
function tone(hue: string, ink: string, fallback: string, inkFallback: string): DialogToneStyle {
  const c = `var(${hue}, ${fallback})`;
  return {
    accent: c,
    background: `color-mix(in srgb, ${c} 8%, transparent)`,
    border: `color-mix(in srgb, ${c} 18%, transparent)`,
    onAccent: `var(${ink}, ${inkFallback})`,
  };
}

export const DIALOG_TONES: Record<DialogTone, DialogToneStyle> = {
  info: tone('--ml-color-info', '--ml-color-info-ink', '#2563EB', '#ffffff'),
  success: tone('--ml-color-success', '--ml-color-success-ink', '#16A34A', '#ffffff'),
  warning: tone('--ml-color-warning', '--ml-color-warning-ink', '#D4AF37', '#ffffff'),
  danger: tone('--ml-color-danger', '--ml-color-danger-ink', '#DC2626', '#ffffff'),
};
