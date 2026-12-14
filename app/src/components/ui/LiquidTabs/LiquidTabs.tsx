/**
 * Accent-themed tab switcher with a liquid sliding indicator.
 *
 * Uses the workspace motion contract (a framer-motion
 * spring, stiffness 420 / damping 30) and a shared `layoutId` so the active pill
 * slides between tabs. Transform and opacity only, never blur or layout, per the
 * glass kit motion rule. The accent drives the active pill, and the active label
 * too unless `activeColor` overrides it.
 *
 * Accessibility (WAI-ARIA tabs pattern): roving tabindex (the active tab is the
 * only tab stop), ArrowLeft/ArrowRight move selection with wraparound, Home/End
 * jump to the first/last enabled tab, disabled tabs are skipped. Optional per-tab
 * `icon` renders before the label; optional `id`/`controls` wire the tab to its
 * panel (`aria-controls`).
 *
 * Edge cases (spec): with zero or one tab there is no indicator and no crash;
 * with no active match, no indicator renders.
 */
import { useId, useRef } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';

import { glass } from '@styles/tokens.glass';

/** One tab. Not exported: its only outside consumer, the program section bar, stopped being a tab strip (D1.5c). */
interface LiquidTab {
  key: string;
  label: string;
  disabled?: boolean;
  /** Optional leading icon, rendered at 14px before the label. */
  icon?: LucideIcon;
  /** Optional DOM id for the tab button (panels point back via aria-labelledby). */
  id?: string;
  /** Optional id of the tabpanel this tab controls (emitted as aria-controls). */
  controls?: string;
}

export interface LiquidTabsProps {
  tabs: LiquidTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  /** Per-workspace accent (e.g. '#9B59B6'); drives the active pill and label. */
  accentHex: string;
  /** Accessible label for the tablist. */
  ariaLabel?: string;
  /**
   * Label colour for INACTIVE tabs. Defaults to the muted token.
   *
   * Opt-in rather than a change to the default, because LiquidTabs is shared by
   * every workspace tab bar and this exists for one surface (the knowledge hub,
   * which sits on a near-black panel where muted grey reads as disabled).
   */
  restColor?: string;
  /**
   * Label colour for the ACTIVE tab. Defaults to the accent, which is the
   * historical behaviour.
   *
   * Pass this when the accent pill already carries the selection and you want
   * the label to stay legible rather than tinted. The knowledge hub does: on
   * its near-black panel the gold label read as a lower-contrast version of the
   * white ones, so selection is carried by the pill fill and ring alone.
   */
  activeColor?: string;
  /** Label weight. Defaults to 600. */
  labelWeight?: number;
  className?: string;
  style?: CSSProperties;
  'data-testid'?: string;
}

const SPRING = { type: 'spring', stiffness: 420, damping: 30 } as const;
const REST_COLOR = 'var(--ml-color-text-muted, #6b6a64)';

/** Tint a #rrggbb hex; falls back to bronze if the accent is malformed. */
function tint(hex: string, alpha: number): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return `rgba(139, 108, 47, ${alpha})`;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
}

/** Next enabled tab index stepping by `delta` with wraparound; -1 when none. */
function nextEnabledIndex(tabs: LiquidTab[], from: number, delta: 1 | -1): number {
  if (tabs.length === 0) return -1;
  let index = from;
  for (let step = 0; step < tabs.length; step += 1) {
    index = (index + delta + tabs.length) % tabs.length;
    if (!tabs[index]?.disabled) return index;
  }
  return -1;
}

/** First (or last) enabled tab index; -1 when none. */
function edgeEnabledIndex(tabs: LiquidTab[], edge: 'first' | 'last'): number {
  const order = edge === 'first' ? tabs.keys() : [...tabs.keys()].reverse();
  for (const index of order) {
    if (!tabs[index]?.disabled) return index;
  }
  return -1;
}

export function LiquidTabs({
  tabs,
  activeKey,
  onSelect,
  accentHex,
  restColor = REST_COLOR,
  activeColor,
  labelWeight = 600,
  ariaLabel,
  className,
  style,
  'data-testid': testId = 'liquid-tabs',
}: LiquidTabsProps) {
  const layoutId = useId();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const moveTo = (index: number) => {
    const target = tabs[index];
    if (index < 0 || !target || target.disabled) return;
    onSelect(target.key);
    buttonRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        moveTo(nextEnabledIndex(tabs, index, 1));
        break;
      case 'ArrowLeft':
        event.preventDefault();
        moveTo(nextEnabledIndex(tabs, index, -1));
        break;
      case 'Home':
        event.preventDefault();
        moveTo(edgeEnabledIndex(tabs, 'first'));
        break;
      case 'End':
        event.preventDefault();
        moveTo(edgeEnabledIndex(tabs, 'last'));
        break;
      default:
        break;
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={className}
      data-testid={testId}
      style={{
        display: 'inline-flex',
        gap: 4,
        padding: 4,
        borderRadius: 11,
        // The plate reads from the chrome glass tier rather than a literal. It
        // used to be `rgba(255, 255, 255, 0.42)` with no dark arm, so on every
        // evening or dark surface it rendered as a flat grey slab: white at 42
        // percent over a near-black panel is grey, and no amount of caller
        // styling reached it. The knowledge hub is the proof it had been noticed
        // and misdiagnosed, since it flips `restColor` and `activeColor` for
        // night while leaving the plate underneath them light.
        background: glass.chrome.bg,
        border: glass.chrome.border,
        ...style,
      }}
    >
      {tabs.map((tab, index) => {
        const active = tab.key === activeKey;
        const Icon = tab.icon;
        return (
          <button
            key={tab.key}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={tab.id}
            aria-selected={active}
            aria-controls={tab.controls}
            disabled={tab.disabled}
            tabIndex={active ? 0 : -1}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onClick={() => {
              if (!tab.disabled) onSelect(tab.key);
            }}
            style={{
              position: 'relative',
              border: 'none',
              background: 'transparent',
              borderRadius: 8,
              padding: '6px 14px',
              fontSize: 12.5,
              fontWeight: labelWeight,
              fontFamily: 'inherit',
              cursor: tab.disabled ? 'not-allowed' : 'pointer',
              color: active ? (activeColor ?? accentHex) : restColor,
              opacity: tab.disabled ? 0.5 : 1,
              transition: 'color 160ms ease',
            }}
          >
            {active ? (
              <motion.span
                aria-hidden
                layoutId={layoutId}
                transition={SPRING}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 8,
                  background: tint(accentHex, 0.14),
                  boxShadow: `inset 0 0 0 1px ${tint(accentHex, 0.24)}`,
                  zIndex: 0,
                }}
              />
            ) : null}
            <span
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {Icon ? <Icon size={14} aria-hidden /> : null}
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
