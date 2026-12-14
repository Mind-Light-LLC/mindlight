import type React from 'react';
import { MessageSquare } from 'lucide-react';
import type { PillBarChip as PillBarChipModel } from './pillBarCopy';
import styles from './pillBar.module.css';

export interface PillBarChipProps {
  chip: PillBarChipModel;
  /** The sheet is open; the chip opened it. */
  expanded: boolean;
  /** Retained for call-site compatibility when orb reaction state is passed. */
  reaction?: string | null;
  onOpen: () => void;
  onReact?: () => void;
}

const ACTIVE_CHIP_STYLE: React.CSSProperties = {
  padding: '0 11px 0 9px',
};

function statusDotStyle(orbState: string): React.CSSProperties {
  return {
    width: 6,
    height: 6,
    flex: '0 0 6px',
    borderRadius: '50%',
    background:
      orbState === 'attention' ? 'currentColor' : 'var(--isl-workspace-accent, var(--isl-gold))',
  };
}

/**
 * The one chip on the bar: an icon-only neutral control button in the trailing
 * group at rest when a thread exists, or a flat status chip with a 6px dot
 * while Phil works or waits on you. Its words remain the capsule's words, so
 * the visual standard (UI-PHIL-01) and focus restoration stay intact.
 */
export function PillBarChip({ chip, expanded, onOpen, onReact }: PillBarChipProps) {
  const isIdle = chip.kind === 'idle' || !chip.label;
  const name = isIdle
    ? 'Open your conversation with Phil'
    : `${chip.label}. Open the conversation with Phil`;
  return (
    <button
      type="button"
      className={isIdle ? `${styles.iconButton} ${styles.control}` : styles.chip}
      style={isIdle ? undefined : ACTIVE_CHIP_STYLE}
      data-kind={isIdle ? 'idle' : chip.kind}
      onClick={onOpen}
      onMouseEnter={onReact}
      onFocus={onReact}
      aria-label={name}
      title={name}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      data-testid="phil-island-capsule"
    >
      {isIdle ? (
        <MessageSquare size={18} aria-hidden="true" />
      ) : (
        <span
          style={statusDotStyle(chip.orbState)}
          data-orb={chip.orbState}
          data-testid="phil-island-orb"
          aria-hidden="true"
        />
      )}
      <span
        className={isIdle ? styles.srOnly : styles.chipLabel}
        role="status"
        data-testid="phil-island-status"
      >
        {isIdle ? 'Phil' : chip.label}
      </span>
    </button>
  );
}
