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
import { Edit3 } from 'lucide-react';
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
 * Mid-screen replacement for `window.prompt()`.
 *
 * Renders a blocking, centered popup with a single text field and
 * Cancel/Confirm buttons. Resolves with the entered string, or `null` if the
 * user cancels (mirrors `window.prompt` semantics).
 *
 * ```tsx
 * const promptDialog = usePromptDialog();
 * const url = await promptDialog({ title: 'Insert link', placeholder: 'https://…' });
 * if (url) { ... }
 * ```
 *
 * On the Modal contract since 2026-09-02 (D1.1a): focus lands in the field
 * and is trapped there, returning to the opener on close; Escape cancels the
 * topmost overlay only; body scroll is locked. `usePromptDialog` captures the
 * caller's nesting depth so a prompt raised from inside a nested dialog
 * registers above it (the provider itself mounts at the app root, depth 0).
 * Layered at `zIndex.navbar + 2`: the public giving page raises these under
 * the marketing navbar, above which the token scale has no rung.
 */

type PromptOptions = {
  title?: string;
  message?: React.ReactNode;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  inputType?: 'text' | 'url' | 'email' | 'number';
  validate?: (value: string) => string | undefined;
};

type PromptDialogFn = (options: string | PromptOptions) => Promise<string | null>;
type PromptRequest = (options: string | PromptOptions, depth: number) => Promise<string | null>;

const PromptDialogContext = createContext<PromptRequest | null>(null);

type NormalizedPromptOptions = Required<Omit<PromptOptions, 'validate'>> &
  Pick<PromptOptions, 'validate'>;
type PromptState = NormalizedPromptOptions & { depth: number };

const normalizeOptions = (options: string | PromptOptions): NormalizedPromptOptions => {
  // A bare string is the title, verbatim, exactly as `window.prompt(message)`.
  const o: PromptOptions = typeof options === 'string' ? { title: options } : options;
  return {
    title: typeof options === 'string' ? options : o.title || 'Enter a value',
    message: o.message || '',
    placeholder: o.placeholder || '',
    defaultValue: o.defaultValue || '',
    confirmLabel: o.confirmLabel || 'Confirm',
    cancelLabel: o.cancelLabel || 'Cancel',
    inputType: o.inputType || 'text',
    validate: o.validate,
  };
};

export const PromptDialogProvider = ({ children }: { children: React.ReactNode }) => {
  const [dialog, setDialog] = useState<PromptState | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const resolverRef = useRef<((value: string | null) => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const closeDialog = useCallback((result: string | null) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    setError(undefined);
    resolver?.(result);
  }, []);

  const showPrompt = useCallback<PromptRequest>(
    (options, depth) =>
      new Promise<string | null>((resolve) => {
        if (resolverRef.current) {
          resolverRef.current(null);
        }
        resolverRef.current = resolve;
        const normalized = normalizeOptions(options);
        setDialog({ ...normalized, depth });
        setValue(normalized.defaultValue);
        setError(undefined);
      }),
    [],
  );

  useEffect(
    () => () => {
      if (resolverRef.current) {
        resolverRef.current(null);
        resolverRef.current = null;
      }
    },
    [],
  );

  const handleConfirm = useCallback(() => {
    if (!dialog) return;
    const validationError = dialog.validate?.(value);
    if (validationError) {
      setError(validationError);
      return;
    }
    closeDialog(value);
  }, [closeDialog, dialog, value]);

  const isOpen = dialog !== null;
  const depth = dialog?.depth ?? 0;
  const overlayId = useOverlayStack(isOpen, depth);
  const cancel = useCallback(() => closeDialog(null), [closeDialog]);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, cancel, true);
  useFocusTrap(isOpen, dialogRef, inputRef);

  const surface = (
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {dialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={cancel}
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
              role="dialog"
              aria-modal="true"
              aria-labelledby="prompt-dialog-title"
              tabIndex={-1}
              style={{
                width: 'min(100%, 440px)',
                background: DIALOG_SURFACE.plate,
                borderRadius: '24px',
                border: `1px solid ${DIALOG_TONES.info.border}`,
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
                  marginBottom: '1.1rem',
                }}
              >
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '14px',
                    background: DIALOG_TONES.info.background,
                    color: DIALOG_TONES.info.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Edit3 size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3
                    id="prompt-dialog-title"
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
                  {dialog.message && (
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
                  )}
                </div>
              </div>

              <input
                ref={inputRef}
                type={dialog.inputType}
                value={value}
                placeholder={dialog.placeholder}
                onChange={(event) => {
                  setValue(event.target.value);
                  if (error) setError(undefined);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleConfirm();
                }}
                aria-invalid={Boolean(error)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  border: `1px solid ${error ? DIALOG_TONES.danger.accent : DIALOG_SURFACE.fieldBorder}`,
                  borderRadius: '12px',
                  padding: '0.72rem 0.9rem',
                  fontSize: '0.92rem',
                  color: DIALOG_SURFACE.ink,
                  outline: 'none',
                }}
              />
              {error && (
                <p
                  style={{
                    margin: '0.5rem 0 0',
                    color: DIALOG_TONES.danger.accent,
                    fontSize: '0.8rem',
                  }}
                >
                  {error}
                </p>
              )}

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
                  onClick={handleConfirm}
                  style={{
                    border: 'none',
                    background: DIALOG_TONES.info.accent,
                    color: DIALOG_TONES.info.onAccent,
                    borderRadius: '999px',
                    padding: '0.72rem 1.15rem',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: `0 10px 24px ${DIALOG_TONES.info.border}`,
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
    <PromptDialogContext.Provider value={showPrompt}>
      {children}
      {typeof document === 'undefined' ? null : createPortal(surface, document.body)}
    </PromptDialogContext.Provider>
  );
};

export const usePromptDialog = (): PromptDialogFn => {
  const request = useContext(PromptDialogContext);
  const depth = useModalDepth();
  const showPrompt = useMemo<PromptDialogFn | null>(
    () => (request ? (options) => request(options, depth) : null),
    [request, depth],
  );

  if (!showPrompt) {
    throw new Error('usePromptDialog must be used within PromptDialogProvider');
  }

  return showPrompt;
};
