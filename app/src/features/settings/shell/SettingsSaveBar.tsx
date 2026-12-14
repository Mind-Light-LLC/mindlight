import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from './settingsTheme';
import { SettingsCtaButton } from '../components/settingsUi';

/* ═══════════════════════════════════════════════════════════════════════════
   SETTINGS SAVE BAR

   One save affordance for every panel that writes.

   Settings shipped three of these. `MyProfileSection` floated a fixed pill in
   the bottom-right corner; `OrganizationIdentityPanel` put an inline gold
   button under the last field; `CalibrationPanel` had its own save row. Same
   job, three shapes, three sets of copy, and only one of them told you
   anything had changed. That is the tell of a page assembled panel by panel
   rather than designed.

   The shape here is the one that scales: a bar docked to the bottom of the
   CONTENT PANE (not the viewport), which appears only when something is
   actually dirty, names what will happen, and keeps a discard beside it.
   Docking to the pane rather than the window matters because the Settings rail
   is a sibling column; a viewport-fixed bar sat over the rail and over the
   Phil dock.
   ═══════════════════════════════════════════════════════════════════════════ */

export type SettingsSaveBarProps = {
  /** Show the bar. Drive this from a real dirty check, never from focus. */
  dirty: boolean;
  saving?: boolean;
  /** Briefly replaces the button with a confirmation. */
  saved?: boolean;
  onSave: () => void;
  onDiscard?: () => void;
  /**
   * The action, named. "Save changes" is the floor; a panel that can say
   * "Save organization profile" should, because the manifest asks every
   * control to name the exact thing that will happen.
   */
  saveLabel?: string;
  /** Blocks save and explains why (e.g. a validation message). */
  blockedReason?: string | null;
  disabled?: boolean;
};

export const SettingsSaveBar: React.FC<SettingsSaveBarProps> = ({
  dirty,
  saving = false,
  saved = false,
  onSave,
  onDiscard,
  saveLabel = 'Save changes',
  blockedReason = null,
  disabled = false,
}) => {
  const reduced = useReducedMotion() ?? false;
  const visible = dirty || saving || saved;
  const blocked = Boolean(blockedReason) || disabled;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          // Entrance follows the manifest: rise 4px and fade over 180ms so the
          // eye reads it as newly arrived. Reduced motion gets the same bar
          // with no travel, never a different layout.
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
          transition={{ duration: reduced ? 0.12 : 0.18, ease: 'easeOut' }}
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 5,
            marginTop: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            padding: '0.75rem 1rem',
            borderRadius: T.radiusGroup,
            border: `1px solid ${T.borderSubtle}`,
            background: T.card,
            boxShadow: T.shadowSoft,
            fontFamily: T.font,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ ...TY.label, color: T.ink }}>
              {saved && !dirty ? 'Saved' : 'Unsaved changes'}
            </div>
            <div style={{ ...TY.caption, color: blockedReason ? T.danger : T.muted }}>
              {blockedReason ||
                (saved && !dirty ? 'Your changes are live.' : 'Nothing is written until you save.')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            {onDiscard && dirty && !saving && (
              <SettingsCtaButton variant="secondary" size="compact" onClick={onDiscard}>
                Discard
              </SettingsCtaButton>
            )}
            <SettingsCtaButton
              variant="primary"
              size="compact"
              onClick={onSave}
              disabled={saving || blocked || (!dirty && saved)}
              icon={
                saving ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden />
                ) : saved && !dirty ? (
                  <Check size={14} aria-hidden />
                ) : null
              }
            >
              {saving ? 'Saving' : saved && !dirty ? 'Saved' : saveLabel}
            </SettingsCtaButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
