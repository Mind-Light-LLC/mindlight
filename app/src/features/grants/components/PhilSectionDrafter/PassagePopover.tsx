import React, { useLayoutEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
} from '../../workspace-v2/grantWorkspaceTokens';
import { useEscapeToClose, useOverlayStack } from '@/components/ui/modal/useModalContract';
import { accentSoft, accentVar } from './drafterBits';
import styles from './philDrafter.module.css';

export interface PassagePopoverProps {
  /** The selected span, verbatim. */
  passage: string;
  /** Where to sit, relative to the draft container. */
  left: number;
  top: number;
  onAsk: (instruction: string) => void;
  onClose: () => void;
}

/** The three asks people make most; the fourth is their own words. */
const QUICK_ASKS: ReadonlyArray<{ label: string; instruction: string }> = [
  { label: 'Tighten', instruction: 'Make this passage shorter and more direct.' },
  {
    label: 'More specific',
    instruction: 'Make this passage more specific, with concrete figures from the sources.',
  },
  {
    label: 'Add a source',
    instruction: 'Ground this passage in a cited source, or remove any claim that has none.',
  },
];

/**
 * Select a passage, tell Phil what to change. Every ask becomes a governed
 * revise of the whole section: Phil rewrites the selected span under the
 * instruction and keeps the rest, and every sentence still has to cite.
 */
export function PassagePopover({ passage, left, top, onAsk, onClose }: PassagePopoverProps) {
  const [free, setFree] = useState('');
  const el = useRef<HTMLDivElement | null>(null);
  // On the overlay contract: the popover registers on the overlay stack so
  // Escape closes IT (the topmost thing), not the workspace shell beneath it.
  const overlayId = useOverlayStack(true, 2);
  useEscapeToClose(true, overlayId, onClose, true);
  // Sit at the selection, but never past the draft's right edge: a popover that
  // runs under the rail loses its free-text field, which is the ask that matters.
  const [clampedLeft, setClampedLeft] = useState(left);
  useLayoutEffect(() => {
    const node = el.current;
    const parentWidth = node?.parentElement?.clientWidth ?? 0;
    const own = node?.offsetWidth ?? 0;
    setClampedLeft(parentWidth && own ? Math.max(0, Math.min(left, parentWidth - own)) : left);
  }, [left]);
  const submitFree = () => {
    if (!free.trim()) return;
    onAsk(free.trim());
  };
  return (
    <div
      data-testid="passage-popover"
      role="toolbar"
      aria-label="Change this passage"
      className={styles.rise}
      ref={el}
      style={{
        ...accentVar,
        position: 'absolute',
        left: clampedLeft,
        top,
        zIndex: 5,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: 6,
        borderRadius: 10,
        background: T.bgSurface,
        border: `1px solid ${accentSoft(22)}`,
        boxShadow: '0 18px 48px rgba(0,0,0,0.18)',
        fontFamily: T.font,
        maxWidth: '100%',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11,
          fontWeight: 700,
          color: GRANTS_ACCENT,
          padding: '0 8px 0 6px',
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        <Sparkles size={11} aria-hidden />
        Change this
      </span>
      {QUICK_ASKS.map((ask) => (
        <button
          key={ask.label}
          type="button"
          data-testid={`passage-ask-${ask.label.toLowerCase().replace(/\s+/g, '-')}`}
          onClick={() => onAsk(ask.instruction)}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid transparent',
            background: 'transparent',
            color: T.ink,
            fontSize: 12,
            fontWeight: 600,
            fontFamily: T.font,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {ask.label}
        </button>
      ))}
      <span
        aria-hidden
        style={{ width: 1, height: 18, background: T.borderSubtle, margin: '0 2px' }}
      />
      <input
        data-testid="passage-ask-free"
        aria-label="Tell Phil what to change"
        placeholder="Tell Phil what to change..."
        value={free}
        onChange={(e) => setFree(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submitFree();
        }}
        style={{
          border: 'none',
          outline: 'none',
          background: 'transparent',
          color: T.ink,
          fontSize: 12,
          fontFamily: T.font,
          fontStyle: free ? 'normal' : 'italic',
          minWidth: 160,
          padding: '6px 6px',
        }}
      />
      <span
        title={passage}
        style={{
          fontSize: 10,
          color: T.muted,
          padding: '0 6px',
          maxWidth: 140,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {passage}
      </span>
    </div>
  );
}
