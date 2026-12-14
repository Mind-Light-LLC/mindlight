// ── Status Badge ────────────────────────────────────────────────────────
export const StatusBadge = ({ status }) => {
  const map = {
    active: { bg: 'rgba(34,197,94,0.1)', text: '#16a34a', label: 'Active' },
    draft: { bg: 'rgba(234,179,8,0.1)', text: 'var(--ml-color-warning, #ca8a04)', label: 'Draft' },
    paused: {
      bg: 'rgba(156,163,175,0.1)',
      text: 'var(--ml-color-text-muted, #6b7280)',
      label: 'Paused',
    },
    completed: { bg: 'rgba(59,130,246,0.1)', text: '#3b82f6', label: 'Completed' },
    cancelled: {
      bg: 'rgba(239,68,68,0.1)',
      text: 'var(--ml-color-danger, #dc2626)',
      label: 'Cancelled',
    },
  };
  const s = map[status] || map.active;
  return (
    <span
      style={{
        padding: '0.2rem 0.55rem',
        borderRadius: '6px',
        fontSize: '0.65rem',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        background: s.bg,
        color: s.text,
      }}
    >
      {s.label}
    </span>
  );
};
