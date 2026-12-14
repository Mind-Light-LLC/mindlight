import React from 'react';
import { PresenceContext } from 'framer-motion';

import type { MotionSpeed } from '@styles/motionTokens';

export interface WorkspaceTabTransitionProps {
  /** Identity of the active tab; changing it swaps the active tab cleanly without opacity blanking. */
  tabKey: string;
  speed?: MotionSpeed;
  rise?: boolean;
  /**
   * Stretch as a flex-column child (`flex: 1; min-height: 0`) so a full-height
   * tab (chat, the Phil rail) can reach the bottom of its parent. The parent
   * must be a flex column. Off by default: auto-height tabs keep the flat
   * content-height layout.
   */
  fill?: boolean;
  children: React.ReactNode;
}

/**
 * Flicker-free workspace tab container. Renders the active tab immediately at
 * full opacity without an exit-to-blank (`opacity: 0`) gap or vertical jump,
 * while isolating nested Framer Motion presence trees via a null PresenceContext.
 */
export function WorkspaceTabTransition({
  tabKey,
  fill = false,
  children,
}: WorkspaceTabTransitionProps) {
  const fillStyle: React.CSSProperties | undefined = fill
    ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }
    : undefined;

  return (
    <div key={tabKey} style={fillStyle}>
      <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>
    </div>
  );
}
