import React, { useEffect, useState } from 'react';
import { useAuthSession } from '@contexts/AuthContext';
import { GlassSheet } from '@components/ui/glass';
import { typography } from '@styles/tokens';
import { FlagTrailList } from './FlagTrailList';
import { FLAG_TOKENS as T, flagSheetStyle, helperStyle, stackStyle } from './flagModel';

/**
 * Your flags, as its own sheet (FLAG_IT_PROGRAM.md, frames D to F, the
 * reporter half of T424). A door calls `openFlagTrail()` and the pane, mounted
 * once in the scene chrome beside `FlagItHost`, raises the shared GlassSheet on
 * the Modal contract: labelled, focus-trapped, Escape closes, min(420px, 92vw).
 *
 * The door is its own window event rather than a second source on
 * `openFlagIt`, because that event opens the new-flag sheet and `flagItBus.ts`
 * is outside this cell's paths; the two helpers below belong beside it and can
 * move there in the cell that wires the doors (the receipt link in the sheet,
 * the rail item). The organization comes from the frame and the reporter is
 * the signed-in user.
 */
export const FLAG_TRAIL_EVENT = 'mindlight:flag-trail:open';

export function openFlagTrail(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(FLAG_TRAIL_EVENT));
}

/** Subscribe to open requests; returns the unsubscribe. */
export function subscribeFlagTrail(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(FLAG_TRAIL_EVENT, listener);
  return () => window.removeEventListener(FLAG_TRAIL_EVENT, listener);
}

export interface FlagTrailPaneProps {
  nonprofitId: string | null | undefined;
}

export function FlagTrailPane({ nonprofitId }: FlagTrailPaneProps): JSX.Element | null {
  // AuthContext is created untyped; the cast names the one field read here.
  const session = useAuthSession() as { user?: { id?: string } | null } | null;
  const [open, setOpen] = useState(false);

  useEffect(() => subscribeFlagTrail(() => setOpen(true)), []);

  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <GlassSheet
      open
      onClose={close}
      aria-label="Your flags"
      data-testid="flag-trail-sheet"
      layer="workspaceDialog"
      style={flagSheetStyle}
    >
      <div style={{ ...stackStyle, padding: '1.1rem' }}>
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: typography.xl,
              fontWeight: typography.bold,
              color: T.ink,
            }}
          >
            Your flags
          </h3>
          <p style={{ ...helperStyle, marginTop: '0.2rem' }}>
            Every flag, and where it is, in your words.
          </p>
        </div>
        <FlagTrailList
          nonprofitId={nonprofitId || null}
          reporterId={session?.user?.id ?? null}
          onClose={close}
        />
      </div>
    </GlassSheet>
  );
}
