import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Sparkles } from 'lucide-react';
import { AI_STYLES } from './constants';
import { neutralGlass } from '@styles/accentGlass';

interface AiGenerateMenuProps {
  isGenerating: boolean;
  showAiMenu: boolean;
  // eslint-disable-next-line no-unused-vars
  setShowAiMenu: (show: boolean) => void;
  // eslint-disable-next-line no-unused-vars
  onGenerate: (style: string) => void;
}

const AiGenerateMenu = ({
  isGenerating,
  showAiMenu,
  setShowAiMenu,
  onGenerate,
}: AiGenerateMenuProps) => (
  <div style={{ position: 'relative', flexShrink: 0 }}>
    <motion.button
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
      onClick={() => setShowAiMenu(!showAiMenu)}
      disabled={isGenerating}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.3rem',
        padding: '0.4rem 0.75rem',
        borderRadius: '8px',
        background: isGenerating
          ? 'rgba(0,0,0,0.04)'
          : 'linear-gradient(135deg, rgba(37, 99, 235,0.15), rgba(37, 99, 235,0.08))',
        border: '1px solid rgba(37, 99, 235,0.2)',
        fontSize: '0.72rem',
        fontWeight: '700',
        color: isGenerating ? '#999' : '#B8860B',
        cursor: isGenerating ? 'wait' : 'pointer',
      }}
    >
      {isGenerating ? (
        <>
          <Loader2 size={13} style={{ animation: 'cdeSpin 1s linear infinite' }} /> Generating…
        </>
      ) : (
        <>
          <Sparkles size={13} /> AI Generate
        </>
      )}
    </motion.button>

    {/* AI style dropdown */}
    <AnimatePresence>
      {showAiMenu && !isGenerating && (
        <>
          <div
            role="presentation"
            onClick={() => setShowAiMenu(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 99 }}
          />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              marginTop: '6px',
              ...neutralGlass(),
              border: '1px solid rgba(0,0,0,0.08)',
              borderRadius: '12px',
              boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              padding: '0.5rem',
              zIndex: 100,
              minWidth: '260px',
            }}
          >
            <div
              style={{
                padding: '0.3rem 0.5rem 0.4rem',
                fontSize: '0.68rem',
                fontWeight: '700',
                color: '#999',
                textTransform: 'uppercase',
              }}
            >
              Choose Document Style
            </div>
            {AI_STYLES.map((s) => (
              <button
                key={s.key}
                onClick={() => {
                  setShowAiMenu(false);
                  onGenerate(s.key);
                }}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  background: 'transparent',
                  transition: 'background 0.15s',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.15rem',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(37, 99, 235,0.06)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                <span
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: '600',
                    color: 'var(--ml-color-text-primary, #333)',
                  }}
                >
                  {s.label}
                </span>
                <span style={{ fontSize: '0.68rem', color: '#999' }}>{s.desc}</span>
              </button>
            ))}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  </div>
);

export default AiGenerateMenu;
