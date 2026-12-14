import React from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Unlink, Clock, Key } from 'lucide-react';

import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
// Pinned, not tokenized: this renders on the connect card, which is white in
// every theme, so an arm-following ink here is light text on white in the
// evening. See `connectFieldTheme.ts`.
import { LIGHT_CARD, STATUS_TINTS } from './connectFieldTheme';
interface LGLConnectedStateProps {
  connection: {
    account_name?: string;
    last_synced_at?: string | number | null;
  };
  syncing: boolean;
  handleSync: () => void;
  handleDisconnect: () => void;
  formatLastSync: (timestamp?: string | number | null) => string;
}

const LGLConnectedState = ({
  connection,
  syncing,
  handleSync,
  handleDisconnect,
  formatLastSync,
}: LGLConnectedStateProps) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          background: STATUS_TINTS.successFill,
          borderRadius: '12px',
          padding: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '10px',
            background: 'rgba(34, 197, 94, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Key size={22} color="#22c55e" />
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: '0.95rem',
              fontWeight: '700',
              color: LIGHT_CARD.headingInk,
            }}
          >
            {connection.account_name || 'LGL Account'}
          </div>
          <div
            style={{
              fontSize: '0.75rem',
              color: LIGHT_CARD.mutedInk,
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Clock size={12} />
            Last synced: {formatLastSync(connection.last_synced_at)}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.75rem' }}>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleSync}
          disabled={syncing}
          style={{
            flex: 1,
            padding: '0.875rem 1rem',
            background: FINANCIAL_TAB_ACCENT,
            border: 'none',
            borderRadius: '12px',
            color: LIGHT_CARD.ink,
            fontSize: '0.85rem',
            fontWeight: '700',
            cursor: syncing ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
          }}
        >
          {syncing ? (
            <>
              <RefreshCw size={16} className="animate-spin" /> Syncing...
            </>
          ) : (
            <>
              <RefreshCw size={16} /> Sync Now
            </>
          )}
        </motion.button>
        <button
          onClick={handleDisconnect}
          style={{
            padding: '0.875rem 1rem',
            background: 'transparent',
            border: '1px solid rgba(0,0,0,0.1)',
            borderRadius: '12px',
            color: LIGHT_CARD.mutedInk,
            fontSize: '0.85rem',
            fontWeight: '600',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Unlink size={16} />
          Disconnect
        </button>
      </div>
    </div>
  );
};

export default LGLConnectedState;
