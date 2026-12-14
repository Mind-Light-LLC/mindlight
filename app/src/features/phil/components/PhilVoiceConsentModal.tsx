import { brand } from '@styles/palette';
import { accentGlass } from '@styles/accentGlass';
import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import { PHIL_VOICE_CONSENT_EXPLAINER } from '../constants/philVoice';

type PhilVoiceConsentModalProps = {
  open: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

/**
 * Consent before Phil's live voice starts.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`,
 * layered on the `modal` rung (promoted above the Phil sheet when raised from
 * inside it), labelled by its title, focus on the first control and restored
 * to the opener on close, Escape declines the way "Not now" does and closes
 * the topmost overlay only. The card is untouched.
 */
export function PhilVoiceConsentModal({ open, onConfirm, onDismiss }: PhilVoiceConsentModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onDismiss, true);
  useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, [open]);
  useFocusTrap(open, cardRef, firstControlRef);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(15, 15, 18, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={{
            maxWidth: 420,
            width: '100%',
            borderRadius: 16,
            padding: '1.25rem 1.35rem',
            background: 'var(--ml-color-surface-elevated, #fffdf8)',
            border: '1px solid rgba(198, 159, 78, 0.35)',
            boxShadow: '0 18px 48px rgba(0,0,0,0.18)',
            outline: 'none',
          }}
        >
          <h2 id={titleId} style={{ margin: '0 0 0.5rem', fontSize: '1.05rem', fontWeight: 800 }}>
            Live voice with Phil
          </h2>
          <p
            style={{
              margin: '0 0 0.75rem',
              fontSize: '0.82rem',
              lineHeight: 1.5,
              color: 'var(--ml-color-text-primary, #44403c)',
            }}
          >
            {PHIL_VOICE_CONSENT_EXPLAINER}{' '}
            <a href="https://mindlight.studio/privacy" target="_blank" rel="noopener noreferrer">
              Privacy
            </a>{' '}
            (mindlight.studio).
          </p>
          <div
            style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}
          >
            <button
              type="button"
              onClick={onDismiss}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: 10,
                border: '1px solid rgba(0,0,0,0.12)',
                background: 'transparent',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.78rem',
              }}
            >
              Not now
            </button>
            <button
              type="button"
              onClick={onConfirm}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: 10,
                border: 'none',
                background: String(accentGlass(brand.gold).background),
                color: '#fff',
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '0.78rem',
              }}
            >
              Agree & continue
            </button>
          </div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
