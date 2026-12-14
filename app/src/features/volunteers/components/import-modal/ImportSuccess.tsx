import { CheckCircle2 } from 'lucide-react';

interface ImportSuccessProps {
  count: number;
  onClose: () => void;
}

export function ImportSuccess({ count, onClose }: ImportSuccessProps) {
  return (
    <div style={{ textAlign: 'center', padding: '2rem 0' }}>
      <div
        style={{
          width: '80px',
          height: '80px',
          borderRadius: '50%',
          background: 'var(--ml-color-success-soft, #f0fdf4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.5rem auto',
        }}
      >
        <CheckCircle2 size={48} color="#22c55e" />
      </div>
      <h3
        style={{
          fontSize: '1.4rem',
          fontWeight: '900',
          color: 'var(--ml-color-text-primary, #000)',
          marginBottom: '0.5rem',
        }}
      >
        Import Successful
      </h3>
      <p style={{ color: 'var(--ml-color-text-muted, #666)', marginBottom: '2rem' }}>
        Successfully imported <strong>{count}</strong> volunteer records to your directory.
      </p>
      <button
        onClick={onClose}
        style={{
          padding: '0.8rem 2rem',
          background: 'var(--ml-glass-surface-bg, #1a1a1a)',
          color: '#fff',
          border: 'none',
          borderRadius: '10px',
          fontWeight: '700',
          cursor: 'pointer',
        }}
      >
        VIEW DIRECTORY
      </button>
    </div>
  );
}
