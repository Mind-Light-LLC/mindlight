// dialog-contract: exempt -- 2026-09-02 (D1.1b): chrome only; the contract is composed by its owner, VolunteerImportModal, which passes the ref and rung in
import { ReactNode, RefObject, useId } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface VolunteerImportModalFrameProps {
  children: ReactNode;
  onClose: () => void;
  /** The card, for the focus trap composed in `VolunteerImportModal`. */
  dialogRef: RefObject<HTMLDivElement>;
  /** The rung resolved by the Modal contract, so nesting layers correctly. */
  zIndex: number;
}

/**
 * The import dialog's chrome. The Modal contract is composed by the owner,
 * `VolunteerImportModal`; this frame only carries the dialog semantics onto
 * the card it draws. The card is untouched since 2026-09-02 (D1.1b).
 */
export function VolunteerImportModalFrame({
  children,
  onClose,
  dialogRef,
  zIndex,
}: VolunteerImportModalFrameProps) {
  const titleId = useId();
  return (
    <AnimatePresence>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
        }}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          style={{
            position: 'absolute',
            inset: 0,
            background: 'var(--ml-glass-overlay-scrim, rgba(0,0,0,0.85))',
            backdropFilter: 'blur(10px)',
          }}
        />
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ scale: 0.9, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0, y: 20 }}
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: '640px',
            background: 'var(--ml-glass-overlay-bg, #ffffff)',
            borderRadius: '24px',
            padding: '2.5rem',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
            maxHeight: '90vh',
            overflowY: 'auto',
            outline: 'none',
          }}
        >
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              position: 'absolute',
              top: '1.5rem',
              right: '1.5rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#888',
            }}
          >
            <X size={24} />
          </button>

          <div style={{ marginBottom: '2rem' }}>
            <h2
              id={titleId}
              style={{
                fontSize: '1.75rem',
                fontWeight: '900',
                margin: '0 0 0.5rem 0',
                color: 'var(--ml-color-text-primary, #000)',
                letterSpacing: '-0.5px',
              }}
            >
              Import Volunteers
            </h2>
            <p
              style={{
                fontSize: '0.95rem',
                color: 'var(--ml-color-text-muted, #555)',
                margin: 0,
                fontWeight: '500',
              }}
            >
              Connect your existing volunteer base from a file or Google Sheets.
            </p>
          </div>

          {children}
        </motion.div>

        <style>{`
          .spin { animation: spin 1s linear infinite; }
          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </AnimatePresence>
  );
}
