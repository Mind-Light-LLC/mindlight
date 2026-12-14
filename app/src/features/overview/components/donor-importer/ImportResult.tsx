import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface ImportResultProps {
  /**
   * `donors` is the number of PEOPLE the file resolved to, `gifts` the number
   * of transaction rows the pipeline accepted. They are almost never equal and
   * this screen used to print the second under the label of the first. Keep
   * them separate: see the note in DonorImporter's handleImport.
   */
  result: { donors: number; gifts: number };
  onClose: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const ImportResult = ({ result, onClose }: ImportResultProps) => (
  <div style={{ textAlign: 'center', padding: '2rem 0' }}>
    <div
      style={{
        width: '80px',
        height: '80px',
        borderRadius: '50%',
        background: '#f0fdf4',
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
        color: '#000',
        marginBottom: '0.5rem',
      }}
    >
      Import Successful
    </h3>
    <p style={{ color: '#666', marginBottom: '2rem' }}>
      Imported <strong>{plural(result.gifts, 'gift', 'gifts')}</strong> from{' '}
      <strong>{plural(result.donors, 'donor', 'donors')}</strong>.
    </p>
    <button
      onClick={onClose}
      style={{
        padding: '0.8rem 2rem',
        background: '#1a1a1a',
        color: '#fff',
        border: 'none',
        borderRadius: '10px',
        fontWeight: '700',
        cursor: 'pointer',
      }}
    >
      CLOSE
    </button>
  </div>
);
