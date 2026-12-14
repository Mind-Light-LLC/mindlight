/**
 * Expandable accordion for a single data source — shows what/how/legal basis.
 */
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaChevronDown, FaBalanceScale, FaSync } from 'react-icons/fa';

const SourceAccordion = ({ source, isOpen, onToggle, color }) => (
  <motion.div
    style={{
      background: isOpen ? 'rgba(255,255,255,0.03)' : 'transparent',
      border: `1px solid ${isOpen ? color + '30' : 'rgba(255,255,255,0.05)'}`,
      borderRadius: '16px',
      overflow: 'hidden',
      transition: 'all 0.3s ease',
    }}
  >
    <div
      onClick={onToggle}
      style={{
        padding: '1.25rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: color,
          flexShrink: 0,
        }}
      />
      <div style={{ flex: 1, fontWeight: '700', fontSize: '0.95rem' }}>{source.name}</div>
      <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
        <FaChevronDown size={12} color="#666" />
      </motion.div>
    </div>

    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.3 }}
          style={{ overflow: 'hidden' }}
        >
          <div
            style={{
              padding: '0 1.5rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.6rem',
                  letterSpacing: '1.5px',
                  color: color,
                  fontWeight: '800',
                  marginBottom: '0.5rem',
                }}
              >
                WHAT WE GET
              </div>
              <div style={{ fontSize: '0.9rem', color: 'rgba(245,239,224,0.7)', lineHeight: 1.7 }}>
                {source.what}
              </div>
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.6rem',
                  letterSpacing: '1.5px',
                  color: color,
                  fontWeight: '800',
                  marginBottom: '0.5rem',
                }}
              >
                HOW WE RECEIVE IT
              </div>
              <div style={{ fontSize: '0.9rem', color: 'rgba(245,239,224,0.7)', lineHeight: 1.7 }}>
                {source.how}
              </div>
            </div>
            <div
              style={{
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.06)',
                borderRadius: '12px',
                padding: '1rem 1.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '0.6rem',
                  letterSpacing: '1.5px',
                  color: '#7EB5A6',
                  fontWeight: '800',
                  marginBottom: '0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <FaBalanceScale size={10} /> LEGAL BASIS
              </div>
              <div style={{ fontSize: '0.85rem', color: 'rgba(245,239,224,0.6)', lineHeight: 1.7 }}>
                {source.legality}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: '#888',
                  background: 'rgba(255,255,255,0.03)',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <FaSync size={8} /> {source.frequency}
              </div>
              {source.url && (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: '0.65rem',
                    color: color,
                    textDecoration: 'none',
                    background: `${color}10`,
                    padding: '0.35rem 0.75rem',
                    borderRadius: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  ↗ Source
                </a>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </motion.div>
);

export default SourceAccordion;
