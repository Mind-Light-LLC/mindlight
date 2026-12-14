/**
 * The composer's sticky bar: close, who this is for, and save.
 *
 * The old bar carried a 1-2-3 step indicator. There are no steps now, so what it
 * shows instead is what is still missing. The save button stays visible and
 * disabled with the reason next to it, rather than being enabled and then
 * throwing a modal listing five problems after the organizer commits.
 */
import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';

import { EVENT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../theme/workspaceTokens';

export interface ComposerHeaderProps {
  onCancel: () => void;
  orgName: string | null;
  onSubmit: () => void;
  canSubmit: boolean;
  /** Human-readable list of what is still required. */
  missing: string[];
}

export function ComposerHeader({
  onCancel,
  orgName,
  onSubmit,
  canSubmit,
  missing,
}: ComposerHeaderProps) {
  return (
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        background: T.bgSurface,
        borderBottom: `1px solid ${T.borderSubtle}`,
        padding: '0.7rem clamp(1rem, 3vw, 2rem)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onCancel}
          aria-label="Close without saving"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: `1px solid ${T.borderSubtle}`,
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: T.muted,
            flexShrink: 0,
          }}
        >
          <X size={17} />
        </motion.button>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: T.ink }}>New event</div>
          {orgName ? (
            <div
              style={{
                fontSize: '0.72rem',
                color: T.muted,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {orgName}
            </div>
          ) : null}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        {!canSubmit && missing.length > 0 ? (
          // Yields its width to the button rather than the other way round. The
          // sheet is a share of the window now, so this bar gets genuinely
          // narrow, and a flex row that will not shrink pushes instead of wraps.
          <span
            style={{
              fontSize: '0.75rem',
              color: T.muted,
              textAlign: 'right',
              maxWidth: '16rem',
              minWidth: 0,
              flexShrink: 1,
            }}
          >
            {describeMissing(missing)}
          </span>
        ) : null}
        <motion.button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit}
          whileHover={canSubmit ? { scale: 1.03 } : undefined}
          whileTap={canSubmit ? { scale: 0.97 } : undefined}
          style={{
            padding: '0.55rem 1.3rem',
            borderRadius: '999px',
            border: 'none',
            fontSize: '0.88rem',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            cursor: canSubmit ? 'pointer' : 'not-allowed',
            color: canSubmit ? ON_ACCENT : T.muted,
            background: canSubmit ? T.accent : T.borderSubtle,
            transition: 'background 0.15s, color 0.15s',
          }}
        >
          Create event
        </motion.button>
      </div>
    </div>
  );
}

/** "Still need a date" / "Still need a date and 2 more". */
function describeMissing(missing: string[]): string {
  const first = missing[0].replace(/ is required$/, '').toLowerCase();
  if (missing.length === 1) return `Still need the ${first}`;
  return `Still need the ${first} and ${missing.length - 1} more`;
}
