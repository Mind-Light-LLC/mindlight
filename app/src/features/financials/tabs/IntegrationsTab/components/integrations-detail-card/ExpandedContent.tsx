import React from 'react';
import { motion } from 'framer-motion';
import { Zap, Loader2, RefreshCw, ShieldCheck, Link2 } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { ConnectorReviewBar } from './ConnectorReviewBar';
import { ActionButton } from './ActionButton';
import type { ConnectorDetailItem } from '../../constants';

import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../../theme/financialGlassTheme';

interface ExpandedContentProps {
  item: Pick<ConnectorDetailItem, 'key' | 'name' | 'fullDesc' | 'features' | 'color'>;
  connected: boolean;
  isAdmin: boolean;
  isSyncing: boolean;
  isConnecting: boolean;
  syncError?: string;
  connectorMeta: unknown;
  lastSyncedAt: unknown;
  onConnect: (key: string) => void;
  onSync: (event: React.MouseEvent<HTMLButtonElement>, key: string) => void;
  onReconnect: (key: string) => void;
  onOpenWorkflows: () => void;
  syncable: readonly string[];
  hasReconnect: readonly string[];
}
/* ──────────────────────────────────────────────────────────────
 *  Expanded Content (extracted to keep arrow fn under 300 lines)
 * ────────────────────────────────────────────────────────────── */
export const ExpandedContent = ({
  item,
  connected,
  isAdmin,
  isSyncing,
  isConnecting,
  syncError,
  connectorMeta,
  lastSyncedAt,
  onConnect,
  onSync,
  onReconnect,
  onOpenWorkflows,
  syncable,
  hasReconnect,
}: ExpandedContentProps) => (
  <motion.div
    initial={{ height: 0, opacity: 0 }}
    animate={{ height: 'auto', opacity: 1 }}
    exit={{ height: 0, opacity: 0 }}
    transition={{ duration: 0.25 }}
    style={{ overflow: 'hidden' }}
  >
    <div style={{ padding: '0 1rem 1rem', borderTop: '1px solid rgba(0,0,0,0.04)' }}>
      <p
        style={{
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #555)',
          lineHeight: 1.6,
          margin: '0.8rem 0',
        }}
      >
        {item.fullDesc}
      </p>

      {/* Feature tags */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
        {(item.features || []).map((f, i) => (
          <span
            key={i}
            style={{
              padding: '0.25rem 0.6rem',
              borderRadius: '8px',
              background: `${item.color}08`,
              border: `1px solid ${item.color}15`,
              fontSize: '0.65rem',
              fontWeight: '600',
              color:
                item.color === 'var(--ml-color-text-primary, #111)' || item.color === '#22c55e'
                  ? 'var(--ml-color-text-primary, #444)'
                  : item.color,
            }}
          >
            {f}
          </span>
        ))}
      </div>

      <ConnectorReviewBar connectorMeta={connectorMeta} lastSyncedAt={lastSyncedAt} />

      {connected && syncError && (
        <p
          role="alert"
          style={{
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontSize: '0.78rem',
            lineHeight: 1.5,
            margin: '0 0 0.75rem',
            overflowWrap: 'anywhere',
          }}
        >
          {item.name} sync failed. {syncError}{' '}
          {isAdmin ? 'Try again.' : 'An administrator can retry.'}
        </p>
      )}

      {/* ── Three-Function Action Bar ──────────────────── */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {connected ? (
          <>
            {/* 1. Connection Status */}
            <StatusBadge connected={connected} />

            {/* 2. Sync Now — admin only */}
            {syncable.includes(item.key) && isAdmin && (
              <ActionButton
                onClick={(e) => {
                  e.stopPropagation();
                  onSync(e, item.key);
                }}
                disabled={isSyncing}
                bg={isSyncing ? 'var(--ml-color-border-subtle, #f5f5f5)' : item.color}
                color={isSyncing ? 'var(--ml-color-border-subtle, #999)' : '#fff'}
                cursor={isSyncing ? 'wait' : 'pointer'}
                icon={isSyncing ? Loader2 : RefreshCw}
                iconClass={isSyncing ? 'spin' : undefined}
                label={isSyncing ? 'Syncing...' : syncError ? 'Retry sync' : 'Sync Now'}
              />
            )}

            {/* 3. Reconnect / Update API Key — admin only */}
            {hasReconnect.includes(item.key) && isAdmin && (
              <ActionButton
                onClick={(e) => {
                  e.stopPropagation();
                  onReconnect(item.key);
                }}
                bg="#fff"
                color="var(--ml-color-border-subtle, #333)"
                border="1px solid rgba(0,0,0,0.1)"
                icon={Link2}
                label="Update API Key"
              />
            )}

            {/* Plaid Workflows */}
            {item.key === 'plaid' && (
              <ActionButton
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWorkflows();
                }}
                bg="linear-gradient(135deg, var(--ml-color-border-subtle, #111), var(--ml-color-border-subtle, #333))"
                color="#22c55e"
                icon={ShieldCheck}
                label="Workflows"
              />
            )}
          </>
        ) : (
          <motion.button
            whileHover={isConnecting ? {} : { scale: 1.02 }}
            whileTap={isConnecting ? {} : { scale: 0.98 }}
            onClick={(e) => {
              e.stopPropagation();
              if (!isConnecting) onConnect(item.key);
            }}
            disabled={isConnecting}
            style={{
              flex: 1,
              padding: '0.6rem',
              borderRadius: '10px',
              border: 'none',
              background: isConnecting
                ? FINANCIAL_NEUTRAL_SURFACE.background
                : FINANCIAL_TAB_ACCENT,
              color: isConnecting ? 'var(--ml-color-text-muted, #888)' : '#fff',
              fontSize: '0.72rem',
              fontWeight: '800',
              cursor: isConnecting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              boxShadow: isConnecting ? 'none' : '0 4px 16px rgba(34, 197, 94,0.12)',
            }}
          >
            {isConnecting ? (
              <>
                <Loader2 size={12} className="spin" /> Connecting...
              </>
            ) : (
              <>
                <Zap size={12} /> Connect Integration
              </>
            )}
          </motion.button>
        )}
      </div>
    </div>
  </motion.div>
);
