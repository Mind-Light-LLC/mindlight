import React from 'react';
import { motion } from 'framer-motion';

export const StatusBadge = ({ status }) => {
  const statusConfig = {
    active: { bg: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', label: 'Active' },
    draft: {
      bg: 'rgba(156, 163, 175, 0.1)',
      color: 'var(--ml-color-text-primary, #9ca3af)',
      label: 'Draft',
    },
    completed: { bg: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', label: 'Completed' },
    paused: { bg: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', label: 'Paused' },
  };
  const config = statusConfig[status] || statusConfig.draft;

  return (
    <span
      style={{
        padding: '0.3rem 0.75rem',
        background: config.bg,
        color: config.color,
        fontSize: '0.7rem',
        fontWeight: '700',
        borderRadius: '12px',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
      }}
    >
      {config.label}
    </span>
  );
};

export const ProgressBar = ({ current, goal }) => {
  const percentage = goal > 0 ? Math.min((current / goal) * 100, 100) : 0;

  return (
    <div style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: '0.5rem',
          fontSize: '0.8rem',
        }}
      >
        <span style={{ fontWeight: '700', color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
          ${current.toLocaleString()}
        </span>
        <span style={{ color: '#888' }}>of ${goal.toLocaleString()} goal</span>
      </div>
      <div
        style={{
          height: '8px',
          background: 'rgba(0,0,0,0.05)',
          borderRadius: '4px',
          overflow: 'hidden',
        }}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          style={{
            height: '100%',
            background:
              percentage >= 100
                ? 'linear-gradient(90deg, #22c55e, #16a34a)'
                : 'linear-gradient(90deg, #2563EB, #f59e0b)',
            borderRadius: '4px',
          }}
        />
      </div>
      <div style={{ textAlign: 'right', fontSize: '0.75rem', color: '#888', marginTop: '0.25rem' }}>
        {percentage.toFixed(0)}% funded
      </div>
    </div>
  );
};
