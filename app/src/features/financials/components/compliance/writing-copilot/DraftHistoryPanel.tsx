import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw } from 'lucide-react';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
const DraftHistoryPanel = ({ show, drafts, onRestore }) => {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          style={{ overflow: 'hidden', marginBottom: '1rem' }}
        >
          <div
            style={{
              padding: '1rem',
              borderRadius: '14px',
              background: 'rgba(139,92,246,0.04)',
              border: '1px solid rgba(139,92,246,0.1)',
            }}
          >
            <div
              style={{
                fontSize: '0.7rem',
                fontWeight: '800',
                color: '#22c55e',
                marginBottom: '0.75rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              Draft History
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                maxHeight: '200px',
                overflowY: 'auto',
              }}
            >
              {drafts.map((draft, i) => (
                <div
                  key={i}
                  onClick={() => {
                    onRestore(i);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRestore(i);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  style={{
                    padding: '0.6rem 0.8rem',
                    borderRadius: '10px',
                    background: FINANCIAL_NEUTRAL_SURFACE.background,
                    border: '1px solid rgba(0,0,0,0.05)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(139,92,246,0.3)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(0,0,0,0.05)')}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--ml-color-text-primary, #333)',
                        margin: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {draft.text?.substring(0, 100)}...
                    </p>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}>
                      <span
                        style={{ fontSize: '0.6rem', color: 'var(--ml-color-text-muted, #999)' }}
                      >
                        {new Date(draft.timestamp).toLocaleString()}
                      </span>
                      {draft.tone && (
                        <span
                          style={{
                            fontSize: '0.55rem',
                            fontWeight: '700',
                            color: '#22c55e',
                            background: 'rgba(139,92,246,0.08)',
                            padding: '0.1rem 0.3rem',
                            borderRadius: '4px',
                          }}
                        >
                          {draft.tone}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '0.55rem',
                          fontWeight: '700',
                          color: '#22c55e',
                          background: 'rgba(34, 197, 94,0.08)',
                          padding: '0.1rem 0.3rem',
                          borderRadius: '4px',
                        }}
                      >
                        {draft.source === 'ai' ? 'AI' : 'Rewrite'}
                      </span>
                    </div>
                  </div>
                  <RotateCcw size={14} color="#22c55e" />
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DraftHistoryPanel;
