import { AlertCircle } from 'lucide-react';

interface ModalErrorProps {
  message: string;
}

export function ModalError({ message }: ModalErrorProps) {
  return (
    <div
      style={{
        marginTop: '1rem',
        padding: '0.75rem 1rem',
        background: 'var(--ml-color-danger-soft, #fef2f2)',
        border: '1px solid var(--ml-color-danger-soft, #fee2e2)',
        borderRadius: '8px',
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        color: '#b91c1c',
        fontSize: '0.8rem',
      }}
    >
      <AlertCircle size={16} /> {message}
    </div>
  );
}
