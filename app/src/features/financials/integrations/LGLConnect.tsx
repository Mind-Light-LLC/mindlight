import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { integrationsApi } from '@api';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import LGLLogo from './LGLLogo';
import LGLConnectedState from './LGLConnectedState';
import LGLConnectForm from './LGLConnectForm';
import LGLProgressToast from './LGLProgressToast';
import { LIGHT_CARD, STATUS_TINTS } from './connectFieldTheme';

interface LGLConnectionRecord {
  id?: string;
  account_name?: string;
  last_synced_at?: string | number | null;
  total_constituents_synced?: number;
  total_gifts_synced?: number;
}

interface LGLConnectProps {
  nonprofitId?: string | null;
  onConnectionChange?: (connection: LGLConnectionRecord | null) => void;
}

const formatLastSync = (timestamp?: string | number | null): string => {
  if (!timestamp) return 'Never';
  const date = new Date(timestamp);
  const diff = Date.now() - date.getTime();
  if (Number.isNaN(diff)) return 'Never';
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} hours ago`;
  return date.toLocaleDateString();
};

const BANNER_BASE: React.CSSProperties = {
  borderRadius: '12px',
  padding: '0.9rem 1rem',
  marginBottom: '1rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
};

const extractErrMsg = (err: unknown, fallback: string): string => {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
};

const LGLConnect: React.FC<LGLConnectProps> = ({ nonprofitId, onConnectionChange }) => {
  const confirm = useConfirmDialog();
  const [connection, setConnection] = useState<LGLConnectionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);

  const fetchConnection = useCallback(async () => {
    if (!nonprofitId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await integrationsApi.getLglConnection(nonprofitId);
      if (Array.isArray(data) && data.length > 0) {
        setConnection(data[0] as LGLConnectionRecord);
      }
    } catch (e) {
      console.error('[LGL] Error fetching connection:', e);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void fetchConnection();
  }, [fetchConnection]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || !nonprofitId) return;

    setConnecting(true);
    setError(null);
    setSyncResult(null);
    setStatusNote('Verifying Little Green Light API key in Vault...');

    try {
      const data = (await integrationsApi.lglConnect(
        nonprofitId,
        apiKey.trim(),
      )) as LGLConnectionRecord | null;
      const resolved = data ?? {};
      setConnection(resolved);
      onConnectionChange?.(resolved);
      const constituents = resolved.total_constituents_synced;
      const gifts = resolved.total_gifts_synced;
      const hasCounts = typeof constituents === 'number' || typeof gifts === 'number';
      setSyncResult({
        success: true,
        message: hasCounts
          ? `Connected · ${constituents ?? 0} constituents and ${gifts ?? 0} gifts on record`
          : 'Connected to Little Green Light.',
      });
    } catch (err) {
      setError(extractErrMsg(err, 'Failed to connect. Please check your API key.'));
    } finally {
      setConnecting(false);
      setStatusNote(null);
    }
  };

  const handleDisconnect = async () => {
    if (!nonprofitId) return;
    const confirmed = await confirm({
      title: 'Disconnect Little Green Light?',
      message: 'Disconnect Little Green Light? Your synced data will remain in Mind Light.',
      confirmLabel: 'Disconnect',
      cancelLabel: 'Keep Connected',
      variant: 'warning',
    });
    if (!confirmed) return;

    try {
      await integrationsApi.lglDisconnect(nonprofitId);
      setConnection(null);
      onConnectionChange?.(null);
      setSyncResult({ success: true, message: 'Little Green Light disconnected' });
    } catch (err) {
      setError(extractErrMsg(err, 'Could not disconnect Little Green Light.'));
    }
  };

  const handleSync = async () => {
    if (!nonprofitId) return;
    setSyncing(true);
    setError(null);
    setSyncResult(null);
    setStatusNote('Syncing constituents and gifts from Little Green Light...');

    try {
      const { data, error: syncErr } = await integrationsApi.lglSync({ nonprofitId });
      if (syncErr) throw syncErr;
      const synced = (data as { synced?: { constituents?: number; gifts?: number } } | null)
        ?.synced;
      const constituents = Number(synced?.constituents ?? 0);
      const gifts = Number(synced?.gifts ?? 0);
      setSyncResult({
        success: true,
        message: `Connected · Synced ${constituents} constituents and ${gifts} gifts`,
      });
      await fetchConnection();
    } catch (err) {
      setError(extractErrMsg(err, 'Sync failed'));
    } finally {
      setSyncing(false);
      setStatusNote(null);
    }
  };

  if (loading) {
    return (
      <div
        style={{
          background: LIGHT_CARD.cardFill,
          border: `1px solid ${LIGHT_CARD.cardBorder}`,
          borderRadius: '20px',
          padding: '2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.75rem',
          color: LIGHT_CARD.mutedInk,
        }}
      >
        <Loader2 size={20} className="animate-spin" />
        <span>Checking LGL connection...</span>
      </div>
    );
  }

  return (
    <div
      style={{
        background: LIGHT_CARD.cardFill,
        border: connection
          ? `1px solid ${STATUS_TINTS.successBorder}`
          : `1px solid ${LIGHT_CARD.cardBorder}`,
        borderRadius: '20px',
        overflow: 'hidden',
        width: '100%',
        maxWidth: '500px',
      }}
    >
      <div
        style={{
          padding: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <LGLLogo size={32} />
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: '1rem',
                fontWeight: 800,
                color: LIGHT_CARD.headingInk,
              }}
            >
              Little Green Light
            </h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: LIGHT_CARD.mutedInk }}>
              {connection ? 'Connected' : 'Donor Management Sync'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {connection ? (
            <>
              <CheckCircle size={18} color={LIGHT_CARD.successInk} />
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: LIGHT_CARD.successInk }}>
                CONNECTED
              </span>
            </>
          ) : (
            <>
              <AlertCircle size={18} color={LIGHT_CARD.iconInk} />
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: LIGHT_CARD.mutedInk }}>
                NOT CONNECTED
              </span>
            </>
          )}
        </div>
      </div>

      <div style={{ padding: '1.5rem' }}>
        {statusNote && (
          <div
            role="status"
            data-testid="lgl-live-status"
            style={{
              ...BANNER_BASE,
              background: LIGHT_CARD.pathFill,
              border: `1px solid ${LIGHT_CARD.panelBorder}`,
            }}
          >
            <Loader2 size={16} color={LIGHT_CARD.headingInk} className="animate-spin" />
            <span style={{ fontSize: '0.85rem', color: LIGHT_CARD.headingInk }}>{statusNote}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            style={{
              ...BANNER_BASE,
              background: STATUS_TINTS.dangerFill,
              border: `1px solid ${STATUS_TINTS.dangerBorder}`,
            }}
          >
            <AlertCircle size={18} color={LIGHT_CARD.dangerInk} />
            <span style={{ fontSize: '0.85rem', color: LIGHT_CARD.dangerInk }}>{error}</span>
          </div>
        )}
        {syncResult && (
          <div
            role="status"
            data-testid="lgl-sync-result"
            style={{
              ...BANNER_BASE,
              background: STATUS_TINTS.successFill,
              border: `1px solid ${STATUS_TINTS.successBorder}`,
            }}
          >
            <CheckCircle size={18} color={LIGHT_CARD.successInk} />
            <span style={{ fontSize: '0.85rem', color: LIGHT_CARD.successInk }}>
              {syncResult.message}
            </span>
          </div>
        )}

        {connection ? (
          <LGLConnectedState
            connection={connection}
            syncing={syncing}
            handleSync={handleSync}
            handleDisconnect={handleDisconnect}
            formatLastSync={formatLastSync}
          />
        ) : (
          <LGLConnectForm
            apiKey={apiKey}
            setApiKey={setApiKey}
            connecting={connecting}
            handleConnect={handleConnect}
          />
        )}
      </div>
      <LGLProgressToast
        progress={syncResult?.success ? 100 : null}
        progressMsg={syncResult?.message ?? ''}
      />
    </div>
  );
};

export default LGLConnect;
