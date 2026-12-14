import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Shield, ShieldAlert } from 'lucide-react';
import { DIALOG_SURFACE, DIALOG_TONES } from '@components/ui/dialogTokens';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { zIndex } from '@styles/tokens';

/**
 * On the Modal contract since 2026-09-02 (D1.1a): labelled `role="dialog"`,
 * focus trapped and restored, Escape closes the topmost overlay only, body
 * scroll locked. The plate, scrim and motion are untouched.
 *
 * The provider mounts at the app root, so its own nesting depth is always 0.
 * `useConfirmDialog` therefore captures the CALLER's depth and the request
 * carries it, so a confirm raised from inside a nested dialog registers above
 * that dialog and owns Escape instead of closing the dialog underneath it.
 *
 * Layered at `zIndex.navbar + 1` rather than a workspace rung: the public
 * giving page raises these under the marketing navbar (100000), and no rung
 * of the token scale sits above it.
 */

type ConfirmVariant = 'danger' | 'warning' | 'info';

type ConfirmOptions = {
  title?: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
};

type ConfirmDialogFn = (options: string | ConfirmOptions) => Promise<boolean>;
type ConfirmRequest = (options: string | ConfirmOptions, depth: number) => Promise<boolean>;
type ConfirmState = Required<ConfirmOptions> & { depth: number };

const ConfirmDialogContext = createContext<ConfirmRequest | null>(null);

const VARIANT_STYLES = {
  danger: {
    icon: ShieldAlert,
    accent: DIALOG_TONES.danger.accent,
    background: DIALOG_TONES.danger.background,
    border: DIALOG_TONES.danger.border,
    onAccent: DIALOG_TONES.danger.onAccent,
  },
  warning: {
    icon: AlertTriangle,
    accent: DIALOG_TONES.warning.accent,
    background: DIALOG_TONES.warning.background,
    border: DIALOG_TONES.warning.border,
    onAccent: DIALOG_TONES.warning.onAccent,
  },
  info: {
    icon: Shield,
    accent: DIALOG_TONES.info.accent,
    background: DIALOG_TONES.info.background,
    border: DIALOG_TONES.info.border,
    onAccent: DIALOG_TONES.info.onAccent,
  },
} as const;

const normalizeOptions = (options: string | ConfirmOptions): Required<ConfirmOptions> => {
  if (typeof options === 'string') {
    return {
      title: 'Are you sure?',
      message: options,
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      variant: 'danger',
    };
  }

  return {
    title: options.title || 'Are you sure?',
    message: options.message || '',
    confirmLabel: options.confirmLabel || 'Confirm',
    cancelLabel: options.cancelLabel || 'Cancel',
    variant: options.variant || 'danger',
  };
};

export const ConfirmDialogProvider = ({ children }: { children: React.ReactNode }) => {
  const [dialog, setDialog] = useState<ConfirmState | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const closeDialog = useCallback((value: boolean) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolver?.(value);
  }, []);

  const confirm = useCallback<ConfirmRequest>(
    (options, depth) =>
      new Promise<boolean>((resolve) => {
        if (resolverRef.current) {
          resolverRef.current(false);
        }
        resolverRef.current = resolve;
        setDialog({ ...normalizeOptions(options), depth });
      }),
    [],
  );

  useEffect(
    () => () => {
      if (resolverRef.current) {
        resolverRef.current(false);
        resolverRef.current = null;
      }
    },
    [],
  );

  const isOpen = dialog !== null;
  const depth = dialog?.depth ?? 0;
  const overlayId = useOverlayStack(isOpen, depth);
  const cancel = useCallback(() => closeDialog(false), [closeDialog]);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, cancel, true);
  useFocusTrap(isOpen, dialogRef);

  const contextValue = useMemo(() => confirm, [confirm]);
  const variant = dialog ? VARIANT_STYLES[dialog.variant] : VARIANT_STYLES.danger;
  const Icon = variant.icon;

  const surface = (
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {dialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={cancel}
            style={{
              position: 'fixed',
              inset: 0,
              background: DIALOG_SURFACE.scrim,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.5rem',
              zIndex: zIndex.navbar + 1,
            }}
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.18 }}
              onClick={(event) => event.stopPropagation()}
              style={{
                width: 'min(100%, 460px)',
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
                    id={titleId}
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

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  marginTop: '1.5rem',
                }}
              >
                <button
                  type="button"
                  onClick={cancel}
                  style={{
                    border: `1px solid ${DIALOG_SURFACE.quietBorder}`,
                    background: DIALOG_SURFACE.quietBg,
                    color: DIALOG_SURFACE.quietInk,
                    borderRadius: '999px',
                    padding: '0.72rem 1.15rem',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {dialog.cancelLabel}
                </button>
                <button
                  type="button"
                  onClick={() => closeDialog(true)}
                  style={{
                    border: 'none',
                    background: variant.accent,
                    color: variant.onAccent,
                    borderRadius: '999px',
                    padding: '0.72rem 1.15rem',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: `0 10px 24px ${variant.border}`,
                  }}
                >
                  {dialog.confirmLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>
  );

  return (
    <ConfirmDialogContext.Provider value={contextValue}>
      {children}
      {typeof document === 'undefined' ? null : createPortal(surface, document.body)}
    </ConfirmDialogContext.Provider>
  );
};

export const useConfirmDialog = (): ConfirmDialogFn => {
  const request = useContext(ConfirmDialogContext);
  const depth = useModalDepth();
  const confirm = useMemo<ConfirmDialogFn | null>(
    () => (request ? (options) => request(options, depth) : null),
    [request, depth],
  );

  if (!confirm) {
    throw new Error('useConfirmDialog must be used within ConfirmDialogProvider');
  }

  return confirm;
};
