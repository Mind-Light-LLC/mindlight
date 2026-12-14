import React from 'react';
import { FileText } from 'lucide-react';

import type { MatchHistoryItem } from '../types';
import { fmtCents } from '../utils/fmtCents';

export interface VendorMatchHistoryProps {
  matchHistory: MatchHistoryItem[];
}

const VendorMatchHistory = ({ matchHistory }: VendorMatchHistoryProps) => (
  <div
    style={{
      borderTop: '1px solid rgba(0,0,0,0.06)',
      paddingTop: '1.15rem',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        marginBottom: '0.75rem',
      }}
    >
      <FileText size={16} color="#059669" />
      <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800 }}>Match history</h4>
    </div>
    {matchHistory.length === 0 ? (
      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ml-color-text-muted, #888)' }}>
        Payments matched in Inbox will show here (for example, paid via Chase •••• 3/2).
      </p>
    ) : (
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.45rem' }}>
        {matchHistory.map((item) => (
          <li
            key={item.transactionId}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1rem',
              padding: '0.65rem 0.8rem',
              borderRadius: 12,
              background: 'rgba(34, 197, 94,0.06)',
              fontSize: '0.78rem',
              fontWeight: 600,
              color: '#065f46',
            }}
          >
            <span>{item.label}</span>
            <span>{fmtCents(item.amount)}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export default VendorMatchHistory;
