import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { CheckCircle, Loader2 } from 'lucide-react';

import { zIndex } from '@styles/tokens';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
// Pinned, not tokenized: this renders on the connect card, which is white in
// every theme, so an arm-following ink here is light text on white in the
// evening. See `connectFieldTheme.ts`.
import { LIGHT_CARD } from './connectFieldTheme';
interface LGLProgressToastProps {
  progress: number | null;
  progressMsg: string;
}

const LGLProgressToast = ({ progress, progressMsg }: LGLProgressToastProps) => {
  if (progress === null) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        data-testid="lgl-progress-toast"
        initial={{ opacity: 0, y: 50, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2rem',
          background: LIGHT_CARD.cardFill,
          borderRadius: '16px',
          padding: '1.25rem 1.5rem',
          width: 'calc(100vw - 2rem)',
          maxWidth: 320,
          boxShadow: '0 20px 40px -10px rgba(0,0,0,0.15), 0 10px 20px -5px rgba(0,0,0,0.1)',
          zIndex: zIndex.toast,
          border: '1px solid rgba(0,0,0,0.06)',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.85rem',
          }}
        >
          {progress === 100 ? (
            <CheckCircle size={22} color="#22c55e" />
          ) : (
            <Loader2 size={22} color="#22c55e" className="animate-spin" />
          )}
          <div
            style={{
              fontSize: '0.9rem',
              fontWeight: '700',
              color: LIGHT_CARD.headingInk,
              lineHeight: '1.2',
            }}
          >
            {progressMsg}
          </div>
        </div>
        <div
          style={{
            background: LIGHT_CARD.pathFill,
            borderRadius: '999px',
            height: '6px',
            overflow: 'hidden',
            width: '100%',
          }}
        >
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            style={{
              background: FINANCIAL_TAB_ACCENT,
              height: '100%',
              borderRadius: '999px',
            }}
          />
        </div>
        <div
          style={{
            textAlign: 'right',
            marginTop: '0.4rem',
            fontSize: '0.7rem',
            color: LIGHT_CARD.mutedInk,
            fontWeight: '800',
          }}
        >
          {progress}%
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
};

export default LGLProgressToast;
