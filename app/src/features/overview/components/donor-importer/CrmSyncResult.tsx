import React from 'react';
import { CheckCircle2 } from 'lucide-react';

interface CrmSyncResultProps {
  syncResult: {
    synced?: {
      contacts?: number;
      donations?: number;
      campaigns?: number;
    };
  };
  onClose: () => void;
}

export const CrmSyncResult = ({ syncResult, onClose }: CrmSyncResultProps) => (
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
      Salesforce Sync Complete
    </h3>
    <p style={{ color: '#666', marginBottom: '0.5rem' }}>
      Synced <strong>{syncResult.synced?.contacts || 0}</strong> contacts and{' '}
      <strong>{syncResult.synced?.donations || 0}</strong> donations.
    </p>
    {syncResult.synced?.campaigns > 0 && (
      <p style={{ color: '#888', fontSize: '0.85rem' }}>
        Plus {syncResult.synced.campaigns} campaigns imported.
      </p>
    )}
    <button
      onClick={onClose}
      style={{
        marginTop: '1.5rem',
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
