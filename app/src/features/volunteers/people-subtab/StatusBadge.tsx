import React from 'react';

// ── Status Badge ────────────────────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const colors = {
    active: { bg: 'rgba(34,197,94,0.1)', text: '#16a34a', border: 'rgba(34,197,94,0.2)' },
    inactive: {
      bg: 'rgba(156,163,175,0.1)',
      text: 'var(--ml-color-text-muted, #6b7280)',
      border: 'rgba(156,163,175,0.2)',
    },
    pending: {
      bg: 'rgba(234,179,8,0.1)',
      text: 'var(--ml-color-warning, #ca8a04)',
      border: 'rgba(234,179,8,0.2)',
    },
    archived: {
      bg: 'rgba(239,68,68,0.1)',
      text: 'var(--ml-color-danger, #dc2626)',
      border: 'rgba(239,68,68,0.2)',
    },
  };
  const c = colors[status] || colors.inactive;
  return (
    <span
      style={{
        padding: '0.25rem 0.6rem',
        borderRadius: '6px',
        fontSize: '0.7rem',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
      }}
    >
      {status}
    </span>
  );
};

export default StatusBadge;
