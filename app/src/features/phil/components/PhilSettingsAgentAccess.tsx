import React, { useCallback, useEffect, useRef, useState } from 'react';
import { intelligenceApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { neutralGlass } from '@styles/accentGlass';
import { PhilSettingsAgentAccessSwitch } from './PhilSettingsAgentAccessSwitch';
import {
  AgentActivityToggle,
  AgentActsFor,
  PhilSettingsAgentActivity,
} from './PhilSettingsAgentActivity';
import { SectionHeader } from './PhilSettingsControls';

type KeyRecord = {
  id: string;
  key_prefix: string;
  name: string | null;
  scopes: string[];
  created_at: string;
  revoked_at: string | null;
  last_used_at?: string | null;
  /** The person who minted the key; an agent key reads and proposes as them. */
  created_by?: string | null;
  created_by_name?: string | null;
};

const optionalText = (value: unknown) =>
  value === undefined || value === null || typeof value === 'string';

function isKeyRecord(value: unknown): value is KeyRecord {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.key_prefix === 'string' &&
    (typeof row.name === 'string' || row.name === null) &&
    Array.isArray(row.scopes) &&
    row.scopes.every((scope) => typeof scope === 'string') &&
    typeof row.created_at === 'string' &&
    (typeof row.revoked_at === 'string' || row.revoked_at === null) &&
    optionalText(row.created_by) &&
    optionalText(row.created_by_name)
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not complete this request. Please retry.';
}

type Props = { nonprofitId: string };

/**
 * The one public address outside agents connect to (decided 2026-10-06). It is
 * also the future OAuth resource and token audience, so it never depends on the
 * Supabase project URL of the build. vercel.json forwards it to the `mcp` function.
 */
const MCP_PUBLIC_ADDRESS = 'https://mindlight.studio/mcp';

const buttonStyle: React.CSSProperties = {
  padding: '0.45rem 0.7rem',
  borderRadius: '12px',
  border: '1px solid rgba(15, 23, 42, 0.1)',
  background: String(neutralGlass().background),
  fontSize: '0.72rem',
  fontWeight: 700,
  cursor: 'pointer',
};

export function PhilSettingsAgentAccess({ nonprofitId }: Props) {
  const workspace = useWorkspace();
  const canManageMcp =
    workspace.dashboardNonprofitId === nonprofitId &&
    typeof workspace.userRole === 'string' &&
    isDashboardLeadershipRole(workspace.userRole);
  const alertDialog = useAlertDialog();
  const confirm = useConfirmDialog();
  const request = useRef(0);
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [agentName, setAgentName] = useState('');
  const [busy, setBusy] = useState(false);
  const [activityKeyId, setActivityKeyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError(null);
    setKeys([]);
    try {
      const result = await intelligenceApi.listPhilApiKeys(nonprofitId);
      if (result.error) throw result.error;
      const rows = (result.data as { keys?: unknown } | null)?.keys;
      if (!Array.isArray(rows) || !rows.every(isKeyRecord)) {
        throw new Error('The key list was incomplete. Please retry.');
      }
      if (current === request.current) setKeys(rows);
    } catch (cause) {
      if (current === request.current) setError(errorMessage(cause));
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    setSecret(null);
    setActivityKeyId(null);
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const create = async (scopes: string[]) => {
    const name = scopes.includes('mcp:read') ? agentName.trim() : 'Cursor / automation';
    if (!name) {
      setError('Enter an agent name before creating a key.');
      return;
    }
    setBusy(true);
    setError(null);
    setSecret(null);
    try {
      const result = await intelligenceApi.createPhilApiKey({ nonprofitId, name, scopes });
      if (result.error) throw result.error;
      const raw = (result.data as { apiKey?: unknown } | null)?.apiKey;
      if (typeof raw === 'string' && raw.length > 0) setSecret(raw);
      await load();
      if (typeof raw !== 'string' || raw.length === 0) {
        setError('The key was created without a visible secret. Revoke it and retry.');
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (key: KeyRecord) => {
    const approved = await confirm({
      title: 'Revoke API key?',
      message: 'This key will stop working immediately.',
      confirmLabel: 'Revoke',
      variant: 'danger',
    });
    if (!approved) return;
    setBusy(true);
    setError(null);
    try {
      const result = await intelligenceApi.revokePhilApiKey({ nonprofitId, keyId: key.id });
      if (result.error) throw result.error;
      await load();
    } catch (cause) {
      const message = errorMessage(cause);
      setError(message);
      await alertDialog({ title: 'Could not revoke key', message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const agentKeys = keys.filter((key) => key.scopes.includes('mcp:read'));
  const contextKeys = keys.filter((key) => !key.scopes.includes('mcp:read'));

  const renderKeys = (rows: KeyRecord[], agent = false) => (
    <ul style={{ listStyle: 'none', margin: '0.4rem 0', padding: 0 }}>
      {rows.map((key) => {
        const label = key.name || 'Unnamed key';
        const open = agent && activityKeyId === key.id;
        return (
          <li
            key={key.id}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              padding: '0.4rem 0',
              borderBottom: '1px solid rgba(0,0,0,0.08)',
              fontSize: '0.75rem',
            }}
          >
            <span>
              <strong>{label}</strong> ({key.key_prefix}…)
              {key.scopes.includes('mcp:stage') ? ' · Read and stage' : ''}
              {key.revoked_at ? ' · Revoked' : ''}
              {agent && <AgentActsFor name={key.created_by_name} personId={key.created_by} />}
            </span>
            <span style={{ display: 'flex', gap: '0.4rem' }}>
              {agent && (
                <AgentActivityToggle
                  open={open}
                  keyId={key.id}
                  agentName={label}
                  onToggle={() => setActivityKeyId(open ? null : key.id)}
                />
              )}
              {!key.revoked_at && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Revoke ${label}`}
                  onClick={() => void revoke(key)}
                  style={buttonStyle}
                >
                  Revoke
                </button>
              )}
            </span>
            {open && (
              <PhilSettingsAgentActivity
                nonprofitId={nonprofitId}
                keyId={key.id}
                agentName={label}
              />
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {canManageMcp && (
        <>
          <SectionHeader>Agent access</SectionHeader>
          <PhilSettingsAgentAccessSwitch nonprofitId={nonprofitId} />
          <p style={{ fontSize: '0.75rem', lineHeight: 1.5 }}>
            Give your agent a key to read approved parts of the organization record. A stage key can
            propose supported changes for a person to approve. Agents cannot approve or execute
            them. Donor records are unavailable to agents.
          </p>
          <p style={{ fontSize: '0.72rem', overflowWrap: 'anywhere' }}>
            MCP endpoint: <code>{MCP_PUBLIC_ADDRESS}</code>
          </p>
          <p style={{ fontSize: '0.72rem' }}>
            Add the endpoint in your agent&apos;s MCP settings and send the key in a Bearer
            authorization header.
          </p>
          <label htmlFor="phil-agent-name" style={{ display: 'block', fontSize: '0.75rem' }}>
            Agent name
          </label>
          <input
            id="phil-agent-name"
            value={agentName}
            maxLength={80}
            onChange={(event) => setAgentName(event.target.value)}
            placeholder="Claude Desktop"
            style={{
              width: '100%',
              padding: '0.45rem 0.6rem',
              borderRadius: '10px',
              border: '1px solid rgba(15, 23, 42, 0.15)',
              fontSize: '0.75rem',
            }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => void create(['mcp:read'])}
              style={buttonStyle}
            >
              Create read-only key
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void create(['mcp:read', 'mcp:stage'])}
              style={buttonStyle}
            >
              Create read and stage key
            </button>
          </div>
          {!loading && !error && agentKeys.length === 0 && <p>No agent keys yet.</p>}
          {renderKeys(agentKeys, true)}
        </>
      )}

      <SectionHeader>Context API keys</SectionHeader>
      <p style={{ fontSize: '0.75rem' }}>
        These keys can read a Phil context bundle. They do not grant MCP access.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void create(['context:read'])}
        style={buttonStyle}
      >
        New context key
      </button>
      {!loading && !error && contextKeys.length === 0 && <p>No context keys yet.</p>}
      {renderKeys(contextKeys)}

      {loading && <p role="status">Loading keys…</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          <button type="button" onClick={() => void load()} style={buttonStyle}>
            Retry loading keys
          </button>
        </p>
      )}
      {secret && (
        <div role="status" style={{ overflowWrap: 'anywhere', marginTop: '0.75rem' }}>
          <strong>Save this key now. It cannot be shown again.</strong>
          <div>
            <code>{secret}</code>
          </div>
          <button type="button" onClick={() => setSecret(null)} style={buttonStyle}>
            Dismiss key
          </button>
        </div>
      )}
    </>
  );
}
