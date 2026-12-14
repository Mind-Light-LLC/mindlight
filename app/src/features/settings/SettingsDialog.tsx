import React, { useId } from 'react';
import { X } from 'lucide-react';
import Modal from '@components/ui/Modal';
import { GlassButton } from '@components/ui/glass';
import { typography } from '@styles/tokens';
import SettingsView from './SettingsView';
import { SETTINGS_SURFACE_VARS, SETTINGS_THEME as T } from './shell';

/**
 * The overlay tier of the theme contract, the same plate `DIALOG_SURFACE`
 * paints for the kit's dialogs. Named by variable, with no literal fallback:
 * both scene arms and the light root declare it, so the plate follows the
 * morning and evening scenes like every other dialog.
 */
const OVERLAY_PLATE = 'var(--ml-glass-overlay-bg-solid)';
const OVERLAY_BORDER = 'var(--ml-glass-overlay-border)';

type SettingsDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  /** The `settings:<panel>` id to open on; null opens the Settings home. */
  panel?: string | null;
  /**
   * Changes on every open. Keys the view so each open starts on the panel it
   * was asked for, not wherever the last visit left it.
   */
  requestKey?: number;
};

/**
 * Settings as a pop-up over the current workspace (founder direction,
 * 2026-10-06), opened from the rail's Settings button, the account menu, or any
 * `settings:<panel>` link.
 *
 * Built on the shared `Modal`, so the dialog contract (portal, scrim, focus
 * trap, Escape, focus restore, `aria-modal`) is the primitive's and not a
 * second copy. The plate is the overlay glass tier, so it follows the morning
 * and evening scenes like every other dialog; the Modal's own white card would
 * sit under evening ink.
 *
 * The body has a bounded height and scrolls inside. `SettingsLayout` fills
 * 100% of its parent, which a page gave it and a dialog has to.
 */
export function SettingsDialog({
  isOpen,
  onClose,
  panel = null,
  requestKey = 0,
}: SettingsDialogProps) {
  const titleId = useId();

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="wide" aria-labelledby={titleId}>
      <div data-testid="settings-dialog" data-scene-native="true" style={plateStyle}>
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span aria-hidden="true" style={accentBarStyle} />
            <h2 id={titleId} style={titleStyle}>
              Settings
            </h2>
          </div>
          <GlassButton
            tone="clear"
            aria-label="Close settings"
            onClick={onClose}
            style={closeStyle}
          >
            <X size={18} aria-hidden="true" />
          </GlassButton>
        </div>
        <div style={bodyStyle}>
          <SettingsView key={requestKey} initialPanel={panel} embedded />
        </div>
      </div>
    </Modal>
  );
}

const plateStyle: React.CSSProperties = {
  ...SETTINGS_SURFACE_VARS,
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minHeight: 0,
  background: OVERLAY_PLATE,
  color: T.ink,
  border: `1px solid ${OVERLAY_BORDER}`,
  borderRadius: 20,
  fontFamily: typography.family,
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '14px 14px 14px 20px',
  borderBottom: `1px solid ${T.borderSubtle}`,
  flexShrink: 0,
};

/** The gold hairline every workspace title carries, in the shared chrome gold. */
const accentBarStyle: React.CSSProperties = {
  width: 3,
  height: 22,
  borderRadius: 2,
  background: 'var(--ml-color-accent-gold, #d4af37)',
  flexShrink: 0,
};

const titleStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: typography.serif,
  fontWeight: 900,
  fontSize: '1.2rem',
  letterSpacing: '-0.02em',
  color: T.ink,
};

/** The kit's clear glass button, drawn round at a 44px target for the close control. */
const closeStyle: React.CSSProperties = {
  width: 44,
  height: 44,
  padding: 0,
  borderRadius: '50%',
  flexShrink: 0,
};

const bodyStyle: React.CSSProperties = {
  height: 'min(78vh, 760px)',
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  padding: '16px 20px 0',
};
