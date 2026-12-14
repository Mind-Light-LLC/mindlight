import React, { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User } from 'lucide-react';
import { resolveStoredProfileAvatarUrl } from '@lib/profileAvatar';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { SettingsCtaButton } from './settingsUi';

type Props = {
  open: boolean;
  onClose: () => void;
  avatarUrl: string;
  previewSrc?: string | null;
  saving: boolean;
  onPickFile: () => void;
  onRemovePhoto: () => void;
};

/**
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`
 * (out of the Settings column's stacking context, as ImageCropModal was in
 * D1.1a), layered on the `modal` rung, labelled by its heading, focus trapped
 * and restored, Escape closes the topmost overlay only. The card is untouched.
 */
export function MyProfilePhotoSheet({
  open,
  onClose,
  avatarUrl,
  previewSrc,
  saving,
  onPickFile,
  onRemovePhoto,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, true);
  useFocusTrap(open, dialogRef);

  if (typeof document === 'undefined') return null;

  const storedAvatarUrl = resolveStoredProfileAvatarUrl({ avatarUrl });
  const rawPreviewSrc = resolveStoredProfileAvatarUrl({ avatarUrl: previewSrc }) ?? storedAvatarUrl;
  const resolvedPreviewSrc = rawPreviewSrc && rawPreviewSrc !== brokenSrc ? rawPreviewSrc : null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {open && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: resolvedZIndex,
              backdropFilter: 'blur(8px)',
            }}
            onClick={onClose}
            role="presentation"
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: T.card,
                borderRadius: '24px',
                padding: '2rem',
                width: '100%',
                maxWidth: '380px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1.25rem',
                boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
                outline: 'none',
              }}
            >
              <h3 id={titleId} style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Profile photo
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: T.muted, textAlign: 'center' }}>
                We suggest a clear face photo. The cropper tries to center your face automatically
                when your browser supports it.
              </p>
              <div
                style={{
                  width: '120px',
                  height: '120px',
                  borderRadius: '50%',
                  background: resolvedPreviewSrc
                    ? 'transparent'
                    : 'linear-gradient(135deg, rgba(212,175,55,0.15), rgba(212,175,55,0.05))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: `4px solid ${T.borderSubtle}`,
                  overflow: 'hidden',
                }}
              >
                {resolvedPreviewSrc ? (
                  <img
                    src={resolvedPreviewSrc}
                    alt=""
                    onError={() => setBrokenSrc(resolvedPreviewSrc)}
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                ) : (
                  <User size={44} color={T.gold} aria-hidden />
                )}
              </div>
              <div
                style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '0.5rem' }}
              >
                <SettingsCtaButton
                  type="button"
                  variant="primary"
                  size="compact"
                  fullWidth
                  onClick={onPickFile}
                  disabled={saving}
                >
                  {storedAvatarUrl ? 'Replace photo' : 'Upload photo'}
                </SettingsCtaButton>
                {storedAvatarUrl ? (
                  <SettingsCtaButton
                    type="button"
                    variant="destructive"
                    size="compact"
                    fullWidth
                    disabled={saving}
                    onClick={onRemovePhoto}
                  >
                    Remove photo
                  </SettingsCtaButton>
                ) : null}
                <SettingsCtaButton
                  type="button"
                  variant="secondary"
                  size="compact"
                  fullWidth
                  onClick={onClose}
                  style={{ marginTop: '0.25rem' }}
                >
                  Close
                </SettingsCtaButton>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
