import type { CSSProperties } from 'react';

/** Assistant prose sits flush on the main column; composer keeps the bordered chrome. */
export const philAssistantMessageSurfaceStyle: CSSProperties = {
  background: 'transparent',
  border: 'none',
  borderRadius: 0,
  padding: 0,
  boxShadow: 'none',
};

/**
 * Primary assistant prose stack. Chat is operational reading, so it uses the
 * same highly legible sans-serif family as the controls around it. Editorial
 * serif remains available for workspace titles, where scanning speed is not the
 * primary job. These values are the single knob for every Phil prose renderer.
 *
 * 1rem (16px) on a 1.65 unitless line, with tabular figures so amounts line up
 * from one line to the next. The measure lives in philMarkdown.module.css.
 */
export const philAssistantMessageTextStyle: CSSProperties = {
  fontFamily: '"Manrope", sans-serif',
  fontSize: '1rem',
  lineHeight: 1.65,
  fontWeight: 400,
  fontVariantNumeric: 'tabular-nums',
  color: 'var(--ml-color-text-primary, #1f2937)',
};
