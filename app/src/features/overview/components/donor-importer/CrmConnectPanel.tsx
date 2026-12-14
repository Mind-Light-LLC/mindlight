import React from 'react';
import { CheckCircle2, AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { CrmConstellation } from './CrmConstellation';

interface CrmConnectPanelProps {
  sfConnected: boolean | null;
  syncing: boolean;
  error: string | null;
  onSync: () => void;
  onConnect: () => void;
}

export const CrmConnectPanel = ({
  sfConnected,
  syncing,
  error,
  onSync,
  onConnect,
}: CrmConnectPanelProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
    {sfConnected === null ? (
      <div style={{ textAlign: 'center', padding: '2rem' }}>
        <Loader2 size={24} className="spin" color="#D4AF37" />
        <p style={{ fontSize: '0.85rem', color: '#888', marginTop: '1rem' }}>
          Checking connection...
        </p>
      </div>
    ) : sfConnected ? (
      <>
        <div
          style={{
            padding: '1.25rem',
            background: '#f0fdf4',
            borderRadius: '12px',
            border: '1px solid #bbf7d0',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <CheckCircle2 size={20} color="#16a34a" />
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.9rem', color: '#166534' }}>
              Salesforce Connected
            </div>
            <div style={{ fontSize: '0.75rem', color: '#15803d' }}>
              Ready to sync contacts and opportunities
            </div>
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '0.75rem 1rem',
              background: '#fef2f2',
              border: '1px solid #fee2e2',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              color: '#b91c1c',
              fontSize: '0.8rem',
            }}
          >
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <button
          onClick={onSync}
          disabled={syncing}
          style={{
            padding: '1rem',
            background: syncing ? '#eee' : '#00A1E0',
            color: syncing ? '#aaa' : '#fff',
            border: 'none',
            borderRadius: '12px',
            fontWeight: '800',
            fontSize: '0.9rem',
            cursor: syncing ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            boxShadow: syncing ? 'none' : '0 4px 12px rgba(0,161,224,0.3)',
          }}
        >
          {syncing ? (
            <>
              <Loader2 size={20} className="spin" /> SYNCING FROM SALESFORCE...
            </>
          ) : (
            <>
              <RefreshCw size={20} /> SYNC CONTACTS & DONATIONS
            </>
          )}
        </button>
      </>
    ) : (
      <CrmConstellation onConnect={onConnect} />
    )}
  </div>
);
