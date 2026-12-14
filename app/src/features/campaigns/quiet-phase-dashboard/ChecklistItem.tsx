import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface ChecklistItemProps {
  label: React.ReactNode;
  completed?: boolean;
  critical?: boolean;
  onToggle?: () => void;
}

// ── Compact Checklist Item ──
export const ChecklistItem = ({ label, completed, critical, onToggle }: ChecklistItemProps) => (
  <motion.div
    whileHover={{ x: 4, background: 'rgba(0,0,0,0.02)' }}
    onClick={onToggle}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '0.6rem 0.8rem',
      background: completed ? 'rgba(34, 197, 94, 0.03)' : 'transparent',
      borderRadius: '12px',
      border: `1px solid ${completed ? 'rgba(34, 197, 94, 0.1)' : 'rgba(0,0,0,0.04)'}`,
      transition: 'all 0.2s',
      cursor: 'pointer',
    }}
  >
    <div
      style={{
        width: '20px',
        height: '20px',
        borderRadius: '50%',
        ...(completed ? accentGlass('#2563EB') : neutralGlass()),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        border: completed ? 'none' : '1px solid rgba(0,0,0,0.1)',
      }}
    >
      {completed && <CheckCircle2 size={12} color="#fff" />}
    </div>
    <span
      style={{
        fontSize: '0.8rem',
        color: completed ? '#888' : '#333',
        textDecoration: completed ? 'line-through' : 'none',
        flex: 1,
        fontWeight: completed ? '400' : '500',
      }}
    >
      {label}
    </span>
    {critical && !completed && (
      <motion.div
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ repeat: Infinity, duration: 2 }}
        style={{ width: '6px', height: '6px', borderRadius: '50%', ...accentGlass('#2563EB') }}
        title="Critical Task"
      />
    )}
  </motion.div>
);
