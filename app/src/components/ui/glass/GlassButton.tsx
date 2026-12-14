import React from 'react';
import styles from './glassButton.module.css';

/**
 * The workspace glass button (the action tier of the glass kit).
 *
 * One standard for every glass action. Before this existed the app carried three
 * unrelated implementations that had drifted apart: ChainButton with private
 * tokens in chainTheme.ts, the `.ml-glass-cta` stylesheet, and a flat gold
 * gradient in the Programs actions that was not glass at all.
 *
 * Material rules are inherited from glassButton.module.css, whose values come
 * from the --ml-glass-button-* properties in theme-contract.css: opaque fallback
 * when backdrop-filter is unsupported, reduced-motion override, and a
 * focus-visible ring that stays legible above glass.
 *
 * Renders a `button` by default, or an `a` when `href` is passed, so a link-shaped
 * CTA keeps link semantics instead of a div with a click handler.
 */

export type GlassButtonTone = 'gold' | 'clear' | 'accent';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

interface GlassButtonOwnProps {
  children: React.ReactNode;
  /**
   * `gold` is the primary action, `clear` the secondary / back action, and
   * `accent` the same material tinted by a per-workspace hex (see `accentHex`).
   */
  tone?: GlassButtonTone;
  /**
   * Workspace accent hex for `tone="accent"`, e.g. the Programs green. Sets the
   * `--ml-glass-button-accent` custom property the accent rules derive border,
   * ink and glow from, so one value drives the whole tint.
   *
   * Ignored by the other tones. Omitting it on `tone="accent"` is safe: the CSS
   * falls back to the neutral ink, which reads as the `clear` tone rather than
   * as a broken button.
   */
  accentHex?: string;
  size?: GlassButtonSize;
  fullWidth?: boolean;
  /** Renders an anchor instead of a button. */
  href?: string;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
}

type ButtonProps = GlassButtonOwnProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, keyof GlassButtonOwnProps>;
type AnchorProps = GlassButtonOwnProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof GlassButtonOwnProps>;

export type GlassButtonProps = ButtonProps | AnchorProps;

const SIZE_CLASS: Record<GlassButtonSize, string> = {
  sm: styles.sm,
  md: styles.md,
  lg: styles.lg,
};

const TONE_CLASS: Record<GlassButtonTone, string> = {
  gold: styles.gold,
  clear: '',
  accent: styles.accent,
};

export function GlassButton({
  children,
  tone = 'gold',
  accentHex,
  size = 'md',
  fullWidth = false,
  href,
  className,
  style,
  ...rest
}: GlassButtonProps): JSX.Element {
  const classes = [
    styles.button,
    TONE_CLASS[tone],
    SIZE_CLASS[size],
    fullWidth ? styles.fullWidth : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

  // The accent hex reaches CSS as a custom property rather than as generated
  // rules, so one inline value drives border, ink, glow and focus ring together.
  // Spread AFTER the caller's style so an explicit override still wins.
  const mergedStyle: React.CSSProperties | undefined =
    tone === 'accent' && accentHex
      ? ({ ...style, '--ml-glass-button-accent': accentHex } as React.CSSProperties)
      : style;

  if (typeof href === 'string') {
    const anchorRest = rest as Omit<AnchorProps, keyof GlassButtonOwnProps>;
    return (
      <a className={classes} href={href} style={mergedStyle} {...anchorRest}>
        {children}
      </a>
    );
  }

  const buttonRest = rest as Omit<ButtonProps, keyof GlassButtonOwnProps>;
  return (
    <button
      className={classes}
      type={buttonRest.type ?? 'button'}
      style={mergedStyle}
      {...buttonRest}
    >
      {children}
    </button>
  );
}
