import { X } from 'lucide-react';

export const EmployeeProfileHeader = ({ roleColor, onClose }) => (
  <>
    {/* Header Cover */}
    <div
      style={{
        height: '110px',
        background: `linear-gradient(135deg, ${roleColor}22, ${roleColor}11)`,
      }}
    />

    <button
      onClick={onClose}
      style={{
        position: 'absolute',
        top: '1rem',
        right: '1rem',
        background: 'var(--ml-glass-surface-bg)',
        border: 'none',
        borderRadius: '50%',
        width: '32px',
        height: '32px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        color: 'var(--ml-color-text-primary)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
      }}
    >
      <X size={16} />
    </button>
  </>
);
