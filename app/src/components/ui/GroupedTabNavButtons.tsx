import React from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';

import { glideTransition, tapPress } from '@styles/motionTokens';
import { AnimatedBadge } from '@components/ui/AnimatedBadge';

/**
 * The two button bodies of GroupedTabNav, split out because the nav itself
 * crossed the 300-line soft target as shared tab behavior (glide, tap, badges)
 * kept accreting into the single file that owns it. The nav keeps the layout,
 * state and style tiers; these own one button each.
 *
 * Every layoutId is prefixed with the caller's `navId` so two mounted navs
 * never share an animation identity and fly indicators at each other.
 */

export type TabChild = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** One-line UtilityTooltip copy; children without it render exactly as before. */
  utility?: string;
};

export type TabGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  color: string;
  children: TabChild[];
};

export interface TabGroupButtonProps {
  group: TabGroup;
  isActive: boolean;
  isGlass: boolean;
  /** Active text/dot color: the glass accent, or the group's own color. */
  rowAccent: string;
  badgeCount: number;
  navId: string;
  onClick: () => void;
}

/** Primary category button, carrying the gliding active plate and underline dot. */
export function TabGroupButton({
  group,
  isActive,
  isGlass,
  rowAccent,
  badgeCount,
  navId,
  onClick,
}: TabGroupButtonProps) {
  const GIcon = group.icon;

  return (
    <motion.button
      type="button"
      role="tab"
      aria-selected={isActive}
      tabIndex={isActive ? 0 : -1}
      onClick={onClick}
      whileTap={tapPress}
      style={{
        flex: '1 1 auto',
        padding: '0.7rem 1rem',
        background: 'transparent',
        border: '1.5px solid transparent',
        borderRadius: '12px',
        color: isActive ? rowAccent : '#999',
        fontSize: '0.82rem',
        fontWeight: isActive ? '800' : '600',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        transition: 'color 0.2s ease, font-weight 0.2s ease',
        position: 'relative',
      }}
    >
      {/* Active plate glides between groups (shared layoutId). It carries the
          fill + border the button itself used to; content sits above it. */}
      {isActive && (
        <motion.div
          layoutId={`${navId}-group-pill`}
          transition={glideTransition}
          aria-hidden
          style={{
            position: 'absolute',
            inset: '-1.5px',
            borderRadius: '12px',
            // Scene-flipping plate. The glass arm read `rgba(15, 23, 42, 0.05)`,
            // a SLATE wash, which is a darkening: on the evening ground it made
            // the selected primary tab recede instead of lift, so the row below
            // it looked more selected than the row above. Accent tints
            // (`${group.color}10`) compose over any ground and stay literal.
            background: isGlass
              ? 'var(--ml-nav-plate-bg, rgba(15, 23, 42, 0.05))'
              : `${group.color}10`,
            border: `1.5px solid ${
              isGlass ? 'var(--ml-nav-plate-border, rgba(15, 23, 42, 0.12))' : `${group.color}30`
            }`,
            pointerEvents: 'none',
          }}
        />
      )}
      <span
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <GIcon size={16} />
        {group.label}
        {badgeCount > 0 && (
          <AnimatedBadge
            count={badgeCount}
            style={{
              background: rowAccent,
              color: '#fff',
              padding: '0.1rem 0.4rem',
              borderRadius: '10px',
              fontSize: '0.65rem',
              fontWeight: '700',
            }}
          />
        )}
      </span>
      {isActive && (
        <motion.div
          layoutId={`${navId}-group-dot`}
          transition={glideTransition}
          style={{
            position: 'absolute',
            bottom: '-2px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '20px',
            height: '3px',
            borderRadius: '2px',
            background: rowAccent,
            pointerEvents: 'none',
          }}
        />
      )}
    </motion.button>
  );
}

export interface TabChildButtonProps {
  child: TabChild;
  isActive: boolean;
  isGlass: boolean;
  /** Lock tier label ('PRO' / 'VERIFIED'); absent means unlocked. */
  lockLabel?: string;
  badgeCount: number;
  subAccent: string;
  navId: string;
  onClick: () => void;
}

/**
 * Sub-tab button, carrying the gliding active pill.
 *
 * forwardRef + `...rest` are load-bearing: UtilityTooltip wraps this button as
 * its trigger, which needs the real DOM node and its own focus/hover handlers
 * on it. Without them the tooltip silently never opens.
 */
export const TabChildButton = React.forwardRef<HTMLButtonElement, TabChildButtonProps>(
  function TabChildButton(
    { child, isActive, isGlass, lockLabel, badgeCount, subAccent, navId, onClick, ...rest },
    ref,
  ) {
    const CIcon = child.icon;
    const isLocked = !!lockLabel;

    return (
      <motion.button
        ref={ref}
        type="button"
        role="tab"
        aria-selected={isActive}
        tabIndex={isActive ? 0 : -1}
        whileTap={isLocked ? undefined : tapPress}
        onClick={onClick}
        {...rest}
        style={{
          padding: '0.5rem 1.2rem',
          background: 'transparent',
          border: '1px solid transparent',
          borderRadius: '9px',
          color: isLocked ? '#bbb' : isActive ? subAccent : '#999',
          fontSize: '0.78rem',
          fontWeight: isActive ? '700' : '600',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          transition: 'color 0.15s ease',
          opacity: isLocked ? 0.6 : 1,
          position: 'relative',
        }}
      >
        {isActive && (
          <motion.div
            layoutId={`${navId}-sub-pill`}
            transition={glideTransition}
            aria-hidden
            style={{
              position: 'absolute',
              inset: '-1px',
              borderRadius: '9px',
              // One fill for both variants, and a token rather than a literal.
              // The glass arm was `rgba(255,255,255,0.82)`, which is a solid
              // white slab by eye and painted itself straight across the
              // evening sub-tab row. `--ml-color-surface-card` (what the
              // default arm used to read) flips correctly but resolves to a
              // 0.05 card wash that this row's own band swallows, so the pill
              // gets its own named lift instead. Morning values are unchanged.
              background: 'var(--ml-nav-pill-bg, rgba(255, 255, 255, 0.82))',
              border: isGlass
                ? '1px solid var(--ml-nav-pill-border, rgba(15, 23, 42, 0.1))'
                : '1px solid rgba(0,0,0,0.08)',
              boxShadow: !isGlass ? '0 1px 4px rgba(0,0,0,0.06)' : 'none',
              pointerEvents: 'none',
            }}
          />
        )}
        <CIcon size={14} style={{ position: 'relative' }} />
        <span style={{ position: 'relative' }}>{child.label}</span>
        {badgeCount > 0 && !isLocked && (
          <AnimatedBadge
            count={badgeCount}
            style={{
              position: 'relative',
              background: subAccent,
              color: '#000',
              padding: '0.1rem 0.4rem',
              borderRadius: '10px',
              fontSize: '0.65rem',
              fontWeight: '700',
            }}
          />
        )}
        {isLocked && (
          <span
            style={{
              position: 'relative',
              background: 'linear-gradient(135deg, #D4AF37, #B8860B)',
              color: '#fff',
              padding: '1px 5px',
              borderRadius: '4px',
              fontSize: '0.55rem',
              fontWeight: '800',
              letterSpacing: '0.5px',
            }}
          >
            {lockLabel}
          </span>
        )}
      </motion.button>
    );
  },
);
