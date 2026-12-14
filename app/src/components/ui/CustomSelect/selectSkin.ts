/**
 * The one skin every dropdown in the product reads.
 *
 * WHY IT IS A MODULE RATHER THAN LITERALS IN THE COMPONENT. The previous version
 * kept its resting colors on scene tokens but painted its INTERACTIVE states from
 * hardcoded hex, applied by mutating `style.color` on the DOM node in
 * `onMouseEnter` / `onMouseLeave`. Three things followed from that, all of them
 * visible in the evening scene:
 *
 *   1. Hover set `#111827` on a menu whose ground is `#221b11`. That is roughly
 *      1.04:1. Pointing at an option ERASED it.
 *   2. Mouse-leave reset to `#4b5563` rather than to the token, so an option the
 *      pointer had merely passed over stayed at about 2.5:1 for the life of the
 *      render. Below the 4.5:1 floor, and PERSISTENT, which is why it read as
 *      "the menu looks broken" rather than as a hover glitch.
 *   3. The menu ground itself was `--ml-color-surface-card`, which the evening
 *      arm defines as `rgba(244, 240, 228, 0.05)`. Five percent. The menu was
 *      95% transparent and the page showed straight through the options.
 *
 * So: no hex in interactive paths, hover state held in React rather than written
 * onto the node, and the menu built on an OPAQUE token. `bg-elevated` is a solid
 * hex in both scene arms (`#221b11` evening, `#f4efe1` morning); `surface-card`
 * is not, and must never be used as a floating surface's only ground.
 *
 * The literals below are FALLBACKS for surfaces outside the dashboard (the scene
 * arms are scoped to `[data-ml-scene]` / `[data-scene-native]` and do not reach
 * public pages), so a page that never opts into the token set looks as it did.
 */

/**
 * The accent that carries selection and the open state.
 *
 * WHY THIS IS NO LONGER BRAND GOLD. Every workspace tab owns an accent
 * (`DASHBOARD_TAB_ACCENTS`: Programs emerald, Grants purple, Donors rose…) and
 * the UI standard's rule is one accent per workspace. A dropdown that was always
 * `#D4AF37` broke that rule on every tab except Home/Trail/Phil — a gold-ringed
 * select sitting in the emerald Programs window read as chrome borrowed from
 * somewhere else.
 *
 * `DashboardFrame` publishes the active tab's accent as `--ml-workspace-accent`
 * on the scene root, so this resolves per-workspace with no prop threading. The
 * gold fallback is what public/marketing pages get, since the variable is scoped
 * to the dashboard frame and never reaches them.
 */
export const SELECT_ACCENT = 'var(--ml-workspace-accent, var(--color-gold, #D4AF37))';

/**
 * The accent as TEXT, which is a different color from the accent as a fill.
 *
 * MEASURED, not guessed. The raw tab hexes are chosen against warm paper, and on
 * the evening ground (`#0c0e12`) they fall through the 4.5:1 floor the header
 * above exists to defend: Campaigns `#2563EB` lands at 2.95:1 on the selected
 * option, Volunteers at 2.94:1, Grants 3.17, Settings 3.10. Brand gold, which is
 * what this component used to paint unconditionally, was 6.18:1 there. So moving
 * to the workspace accent FIXED the morning scene (gold on warm paper is 1.78:1,
 * worse than every accent that replaced it) and broke the evening one.
 *
 * `DashboardFrame` therefore publishes a second variable: the same accent lifted
 * toward white in the evening arm, left alone in the morning arm. At 70% accent
 * the worst workspace clears 5.10:1 while the hue is still plainly itself.
 *
 * Fills, borders and the ring keep reading the UNLIFTED accent below, because a
 * 14%-alpha wash carries no text and lifting it would only wash out the tint.
 * Off-dashboard both variables are unset and this collapses to brand gold, which
 * is the public/marketing behaviour and is unchanged by any of the above.
 */
export const SELECT_ACCENT_INK =
  'var(--ml-workspace-accent-ink, var(--ml-workspace-accent, var(--color-gold, #D4AF37)))';

/** Accent at a given alpha. Keeps the soft/line/ring trio following the tab. */
const accentAt = (pct: number) => `color-mix(in srgb, ${SELECT_ACCENT} ${pct}%, transparent)`;

export const SELECT_SKIN = {
  /** Resting trigger fill for `field`. Raised card, so it reads as a control. */
  trigger: 'var(--ml-color-surface-card, #ffffff)',
  /** Trigger fill under the pointer. */
  triggerHover: 'var(--ml-color-bg-elevated, #fbfbfa)',
  /**
   * The floating menu's ground. MUST stay opaque: see note 3 above. Anything
   * translucent here shows the page through the options.
   */
  menu: 'var(--ml-color-bg-elevated, #ffffff)',
  /** Hovered option fill. Neutral, so hover never impersonates selection. */
  optionHover: 'var(--ml-color-bg-surface, #f4f4f5)',
  border: 'var(--ml-color-border-subtle, #e5e7eb)',
  borderStrong: 'var(--ml-color-border-strong, #d1d5db)',
  text: 'var(--ml-color-text-primary, #374151)',
  muted: 'var(--ml-color-text-muted, #6b7280)',
  /** Text only. The lifted variant, for the reason `SELECT_ACCENT_INK` documents. */
  accent: SELECT_ACCENT_INK,
  accentSoft: accentAt(14),
  accentLine: accentAt(34),
  /** The focus ring on an open trigger. */
  accentRing: `0 0 0 3px ${accentAt(16)}`,
  shadow: 'var(--ml-shadow-soft, 0 16px 40px -20px rgba(15, 23, 42, 0.45))',
} as const;

/**
 * How the trigger presents itself.
 *
 * `field` is a form control and looks like one: bordered, filled, always visibly
 * present because a form must show every input it is asking for. Use it inside
 * modals, wizards, and anything with sibling `<input>`s — a boxless select next
 * to boxed text inputs reads as unfinished, not as clean.
 *
 * `inline` is a CONTEXT SWITCHER: the program picker on Beneficiaries, the
 * period picker on a report, the "showing X" control at the head of a table.
 * These are not questions the page is asking. They report the state the
 * workspace is already in, and the answer is usually the only one that matters
 * on screen, so the resting control is just its own value plus a chevron. It
 * earns a soft ground under the pointer (which is what says "clickable" once the
 * border is gone) and the workspace accent when open.
 *
 * `field` stays the DEFAULT despite `inline` being the nicer look, because the
 * consumer split is about 45 form contexts to 19 workspace ones. Defaulting to
 * `inline` would silently strip affordance from three quarters of the call sites
 * and require touching all of them to put it back. Reach for `inline`
 * deliberately, on toolbars and table headers; leave forms alone.
 *
 * WHAT IS AND IS NOT CONVERTED, so the next reader does not mistake a deliberate
 * boundary for an unfinished sweep. Of 84 call sites, 38 declare a variant or
 * pass nothing but layout. The other 46 still pass a shared style constant
 * (`inputStyle`, `modalInputStyle`, `addVendorInputStyle`, the grants `T.card`
 * field constants, and about eight more), and the caller's `style` is spread
 * AFTER the variant on the trigger, so on those sites the variant is inert.
 *
 * That is on purpose and it is not laziness. Nearly every one of them is a form
 * whose select sits beside `<input>`s painted by the SAME constant. Converting
 * the select alone would stop it matching its own siblings, which is worse than
 * either end state; the sibling inputs have to move in the same change, and that
 * is a per-form design decision rather than a mechanical edit. Those sites are
 * also not regressed by the accent work: their menu still tints to the workspace,
 * because a caller's `style` reaches only the trigger and never `optionStyle`.
 *
 * `chip` is a FILTER. A filter bar spends most of its life with nothing set, and
 * three equal-weight boxes shouting at that moment is noise, so the resting chip
 * is nearly invisible and only earns a fill once it is actually narrowing
 * something. That is what `active` is for: the CALLER decides what counts as set,
 * because "all statuses" is a real value and only the caller knows it means
 * "no filter".
 */
export type SelectVariant = 'field' | 'inline' | 'chip';

/**
 * Guaranteed inline-end breathing room on the chevron itself, even when a caller
 * spreads a tighter `inputStyle` padding onto the trigger button. Keeps the
 * dropdown arrow inset from the right border edge across every call site.
 */
export const SELECT_CHEVRON_INSET: Record<SelectVariant, string> = {
  field: '0.25rem',
  chip: '0.2rem',
  inline: '0.15rem',
};

interface TriggerStyleArgs {
  variant: SelectVariant;
  isOpen: boolean;
  active: boolean;
  disabled: boolean;
  /**
   * Pointer is over the trigger. Held in React by the component and passed in —
   * never written onto the node, for the reason the header documents.
   */
  hovered?: boolean;
}

/** Resting + open styling for the trigger, per variant. */
export function triggerStyle({
  variant,
  isOpen,
  active,
  disabled,
  hovered = false,
}: TriggerStyleArgs): React.CSSProperties {
  const lit = isOpen || active;

  if (variant === 'chip') {
    return {
      padding: '0.4rem 0.85rem',
      borderRadius: '999px',
      // A chip that is doing nothing carries no border at all. Once it is
      // filtering, the accent line plus the soft fill make it scannable without
      // reading the label.
      border: `1px solid ${lit ? SELECT_SKIN.accentLine : 'transparent'}`,
      background: lit
        ? SELECT_SKIN.accentSoft
        : hovered && !disabled
          ? SELECT_SKIN.optionHover
          : 'transparent',
      color: lit ? SELECT_SKIN.accent : SELECT_SKIN.muted,
      fontWeight: active ? 600 : 500,
      boxShadow: isOpen ? SELECT_SKIN.accentRing : 'none',
      opacity: disabled ? 0.55 : 1,
    };
  }

  if (variant === 'inline') {
    return {
      // Tighter than `field`: this sits in a line of text-weight chrome, so it
      // should occupy about as much room as its own label would.
      padding: '0.35rem 0.7rem',
      borderRadius: '8px',
      // Transparent rather than absent, so opening the menu does not reflow the
      // row by a pixel in each direction.
      border: `1px solid ${isOpen ? SELECT_SKIN.accentLine : 'transparent'}`,
      background: isOpen
        ? SELECT_SKIN.accentSoft
        : hovered && !disabled
          ? SELECT_SKIN.optionHover
          : 'transparent',
      // The VALUE, not a placeholder: it stays at full text color at rest so the
      // row reads as "Program: Youth Mentorship" rather than as an empty input.
      color: isOpen ? SELECT_SKIN.accent : SELECT_SKIN.text,
      fontWeight: 600,
      boxShadow: 'none',
      opacity: disabled ? 0.55 : 1,
    };
  }

  return {
    padding: '0.55rem 1rem',
    borderRadius: '10px',
    border: `1px solid ${isOpen ? SELECT_SKIN.accentLine : SELECT_SKIN.border}`,
    background: hovered && !disabled && !isOpen ? SELECT_SKIN.triggerHover : SELECT_SKIN.trigger,
    color: isOpen ? SELECT_SKIN.accent : SELECT_SKIN.text,
    // 500, not the old 600. Manrope is a wide geometric face and 600 at control
    // sizes reads slabby, which is the note the grants type scale already makes.
    fontWeight: 500,
    // No resting drop shadow. Border + fill already say "control"; the third cue
    // was what made a row of these read as a stack of boxes.
    boxShadow: isOpen ? SELECT_SKIN.accentRing : 'none',
    opacity: disabled ? 0.6 : 1,
  };
}

/** Per-option styling. `highlighted` is keyboard or pointer focus, not selection. */
export function optionStyle(selected: boolean, highlighted: boolean, disabled: boolean) {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: '0.55rem',
    width: '100%',
    padding: '0.5rem 0.65rem',
    // Selection wins over highlight, so the selected row stays findable while
    // the keyboard walks past it.
    background: selected
      ? SELECT_SKIN.accentSoft
      : highlighted
        ? SELECT_SKIN.optionHover
        : 'transparent',
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.875rem',
    // Never a literal. `muted` at reduced opacity is the disabled treatment in
    // both scenes; a fixed grey is only ever correct in one of them.
    color: disabled ? SELECT_SKIN.muted : selected ? SELECT_SKIN.accent : SELECT_SKIN.text,
    opacity: disabled ? 0.5 : 1,
    fontWeight: selected ? 600 : 500,
    cursor: disabled ? 'not-allowed' : 'pointer',
    textAlign: 'left' as const,
    transition: 'background 0.12s ease, color 0.12s ease',
  };
}
