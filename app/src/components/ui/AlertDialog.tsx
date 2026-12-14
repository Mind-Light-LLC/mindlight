import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { zIndex } from '@styles/tokens';
import { DIALOG_SURFACE, DIALOG_TONES } from './dialogTokens';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useOverlayStack,
  useScrollLock,
} from './modal/useModalContract';

/**
 * Mid-screen replacement for `window.alert()`.
 *
 * Renders a blocking, centered popup with a single acknowledgement button.
 * Use this instead of the native browser `alert()` dialog anywhere the app
 * needs to surface a message the user must actively dismiss. For
 * non-blocking notices, prefer `useToast()` from `@components/ui/Toast`.
 *
 * ```tsx
 * const alertDialog = useAlertDialog();
 * await alertDialog({ title: 'Upload failed', message: 'Try again.', variant: 'error' });
 * ```
 *
 * On the Modal contract since 2026-09-02 (D1.1a): focus trapped on the button
 * and restored on close, Escape closes the topmost overlay only, body scroll
 * locked. Enter still acknowledges, as it always has. `useAlertDialog`
 * captures the caller's nesting depth so an alert raised from inside a nested
 * dialog registers above it (the provider itself mounts at the app root, at
 * depth 0). Layered at `zIndex.navbar + 2`: the public giving page raises
 * these under the marketing navbar, above which the token scale has no rung.
 */

type AlertVariant = 'info' | 'success' | 'warning' | 'error';

type AlertOptions = {
  title?: string;
  message?: React.ReactNode;
  buttonLabel?: string;
  variant?: AlertVariant;
};

type AlertDialogFn = (options: string | AlertOptions) => Promise<void>;
type AlertRequest = (options: string | AlertOptions, depth: number) => Promise<void>;
type AlertState = Required<AlertOptions> & { depth: number };

const AlertDialogContext = createContext<AlertRequest | null>(null);

const VARIANT_STYLES = {
  info: {
    icon: Info,
    accent: DIALOG_TONES.info.accent,
    background: DIALOG_TONES.info.background,
    border: DIALOG_TONES.info.border,
    onAccent: DIALOG_TONES.info.onAccent,
    defaultTitle: 'Notice',
  },
  success: {
    icon: CheckCircle2,
    accent: DIALOG_TONES.success.accent,
    background: DIALOG_TONES.success.background,
    border: DIALOG_TONES.success.border,
    onAccent: DIALOG_TONES.success.onAccent,
    defaultTitle: 'Success',
  },
  warning: {
    icon: AlertTriangle,
    accent: DIALOG_TONES.warning.accent,
    background: DIALOG_TONES.warning.background,
    border: DIALOG_TONES.warning.border,
    onAccent: DIALOG_TONES.warning.onAccent,
    defaultTitle: 'Warning',
  },
  error: {
    icon: XCircle,
    accent: DIALOG_TONES.danger.accent,
    background: DIALOG_TONES.danger.background,
    border: DIALOG_TONES.danger.border,
    onAccent: DIALOG_TONES.danger.onAccent,
    defaultTitle: 'Something went wrong',
  },
} as const;

const normalizeOptions = (options: string | AlertOptions): Required<AlertOptions> => {
  if (typeof options === 'string') {
    return {
      title: VARIANT_STYLES.info.defaultTitle,
      message: options,
      buttonLabel: 'OK',
      variant: 'info',
    };
  }

  const variant = options.variant || 'info';
  return {
    title: options.title || VARIANT_STYLES[variant].defaultTitle,
    message: options.message || '',
    buttonLabel: options.buttonLabel || 'OK',
    variant,
  };
};

export const AlertDialogProvider = ({ children }: { children: React.ReactNode }) => {
  const [dialog, setDialog] = useState<AlertState | null>(null);
  const resolverRef = useRef<(() => void) | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const closeDialog = useCallback(() => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolver?.();
  }, []);

  const showAlert = useCallback<AlertRequest>(
    (options, depth) =>
      new Promise<void>((resolve) => {
        if (resolverRef.current) {
          resolverRef.current();
        }
        resolverRef.current = resolve;
        setDialog({ ...normalizeOptions(options), depth });
      }),
    [],
  );

  useEffect(
    () => () => {
      if (resolverRef.current) {
        resolverRef.current();
        resolverRef.current = null;
      }
    },
    [],
  );

  // Enter acknowledges from anywhere; Escape belongs to the contract below.
  useEffect(() => {
    if (!dialog) return undefined;
    const handleEnter = (event: KeyboardEvent) => {
      if (event.key === 'Enter') closeDialog();
    };
    window.addEventListener('keydown', handleEnter);
    return () => window.removeEventListener('keydown', handleEnter);
  }, [closeDialog, dialog]);

  const isOpen = dialog !== null;
  const depth = dialog?.depth ?? 0;
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, closeDialog, true);
  useFocusTrap(isOpen, dialogRef, buttonRef);

  const contextValue = useMemo(() => showAlert, [showAlert]);
  const variant = dialog ? VARIANT_STYLES[dialog.variant] : VARIANT_STYLES.info;
  const Icon = variant.icon;

  const surface = (
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {dialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDialog}
            role="presentation"
            style={{
              position: 'fixed',
              inset: 0,
              background: DIALOG_SURFACE.scrim,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.5rem',
              zIndex: zIndex.navbar + 2,
            }}
          >
            <motion.div
              ref={dialogRef}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18 }}
              onClick={(event) => event.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="alert-dialog-title"
              tabIndex={-1}
              style={{
                width: 'min(100%, 440px)',
                background: DIALOG_SURFACE.plate,
                borderRadius: '24px',
                border: `1px solid ${variant.border}`,
                boxShadow: DIALOG_SURFACE.shadow,
                padding: '1.75rem',
                outline: 'none',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.9rem',
                  marginBottom: '1rem',
                }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '14px',
                    background: variant.background,
                    color: variant.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3
                    id="alert-dialog-title"
                    style={{
                      margin: 0,
                      color: DIALOG_SURFACE.ink,
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {dialog.title}
                  </h3>
                  {typeof dialog.message === 'string' ? (
                    <p
                      style={{
                        margin: '0.55rem 0 0 0',
                        color: DIALOG_SURFACE.muted,
                        fontSize: '0.92rem',
                        lineHeight: 1.6,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {dialog.message}
                    </p>
                  ) : (
                    <div
                      style={{
                        marginTop: '0.55rem',
                        color: DIALOG_SURFACE.muted,
                        fontSize: '0.92rem',
                        lineHeight: 1.6,
                      }}
                    >
                      {dialog.message}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button
                  ref={buttonRef}
                  type="button"
                  onClick={closeDialog}
                  style={{
                    border: 'none',
                    background: variant.accent,
                    // Tracks the ACCENT, not the ground. The evening status hues are
                    // lifted toward the light end so they read on a dark page,
                    // which makes a white label on them near-invisible.
                    color: variant.onAccent,
                    borderRadius: '999px',
                    padding: '0.72rem 1.4rem',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: `0 10px 24px ${variant.border}`,
                  }}
                >
                  {dialog.buttonLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>
  );

  return (
    <AlertDialogContext.Provider value={contextValue}>
      {children}
      {typeof document === 'undefined' ? null : createPortal(surface, document.body)}
    </AlertDialogContext.Provider>
  );
};

export const useAlertDialog = (): AlertDialogFn => {
  const request = useContext(AlertDialogContext);
  const depth = useModalDepth();
  const showAlert = useMemo<AlertDialogFn | null>(
    () => (request ? (options) => request(options, depth) : null),
    [request, depth],
  );

  if (!showAlert) {
    throw new Error('useAlertDialog must be used within AlertDialogProvider');
  }

  return showAlert;
};
