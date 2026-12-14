import React from 'react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

interface FAQItemProps {
  item: { q: string; a: string };
  isOpen: boolean;
  onToggle: () => void;
}

const FAQItem = ({ item, isOpen, onToggle }: FAQItemProps) => (
  <div
    style={{
      background: isOpen ? 'rgba(212,175,55,0.04)' : T.card,
      border: `1px solid ${isOpen ? 'rgba(212,175,55,0.2)' : 'rgba(0,0,0,0.06)'}`,
      borderRadius: '14px',
      overflow: 'hidden',
      transition: 'all 0.2s ease',
    }}
  >
    <button
      onClick={onToggle}
      style={{
        width: '100%',
        padding: '1rem 1.25rem',
        background: 'none',
        border: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        cursor: 'pointer',
        textAlign: 'left',
        gap: '1rem',
      }}
    >
      <span style={{ fontSize: '0.85rem', fontWeight: '600', color: T.ink, lineHeight: '1.4' }}>
        {item.q}
      </span>
      <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
        <ChevronDown size={16} color={T.muted} />
      </motion.div>
    </button>
    {isOpen && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        style={{ padding: '0 1.25rem 1.25rem' }}
      >
        <p
          style={{
            fontSize: '0.8rem',
            color: T.muted,
            lineHeight: '1.6',
            margin: 0,
            borderTop: '1px solid rgba(0,0,0,0.04)',
            paddingTop: '0.75rem',
          }}
        >
          {item.a}
        </p>
      </motion.div>
    )}
  </div>
);

export default FAQItem;
