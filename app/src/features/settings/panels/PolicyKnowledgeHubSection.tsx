import React, { useCallback, useEffect, useState } from 'react';
import { api } from '@api';
import { SettingsGroup, SettingsRow } from '../shell/SettingsGroup';
import {
  STAKEHOLDER_INPUT_STYLE,
  STAKEHOLDER_PILL_BTN_STYLE,
  STAKEHOLDER_PRIMARY_BTN_STYLE,
} from './StakeholderMatchingRulesPanel';

type PolicyProviderKey = 'slack' | 'notion' | 'confluence' | 'sharepoint';

const PROVIDERS: ReadonlyArray<{
  readonly key: PolicyProviderKey;
  readonly label: string;
  readonly tokenLabel: string;
  readonly hint: string;
}> = [
  {
    key: 'slack',
    label: 'Slack Bot & Policy Channels',
    tokenLabel: 'Slack Bot Token (xoxb-...)',
    hint: 'Answers @Phil mentions, posts interactive approval cards, and indexes pinned policy channels.',
  },
  {
    key: 'notion',
    label: 'Notion Policy Wiki',
    tokenLabel: 'Notion Integration Secret (ntn_...)',
    hint: 'Indexes shared internal policy pages and handbooks into Phil knowledge chunks.',
  },
  {
    key: 'confluence',
    label: 'Atlassian Confluence',
    tokenLabel: 'Confluence API Token or OAuth Token',
    hint: 'Syncs policy spaces from https://<workspace>.atlassian.net into Phil knowledge chunks.',
  },
  {
    key: 'sharepoint',
    label: 'SharePoint / Microsoft 365',
    tokenLabel: 'Microsoft Graph Access Token',
    hint: 'Reads policy and SOP documents from your SharePoint drive into Phil knowledge chunks.',
  },
];

export function PolicyKnowledgeHubSection(props: {
  readonly nonprofitId: string | null;
}): React.ReactElement {
  const { nonprofitId } = props;
  const [selected, setSelected] = useState<PolicyProviderKey>('slack');
  const [connectedSet, setConnectedSet] = useState<Record<string, boolean>>({});
  const [fileCounts, setFileCounts] = useState<Record<string, number>>({});
  const [slackOAuthUrl, setSlackOAuthUrl] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    if (!nonprofitId || typeof api?.invoke !== 'function') return;
    try {
      const { data } = await api.invoke('phil', {
        action: 'policy-hub-status',
        nonprofitId,
      });
      const payload = (data ?? {}) as Record<string, unknown>;
      if (payload.ok !== true) return;
      const nextConnected: Record<string, boolean> = {};
      for (const row of Array.isArray(payload.providers)
        ? (payload.providers as Array<Record<string, unknown>>)
        : []) {
        const p = typeof row.provider === 'string' ? row.provider : '';
        if (p && row.status === 'connected') nextConnected[p] = true;
      }
      setConnectedSet(nextConnected);
      if (payload.indexedFileCounts && typeof payload.indexedFileCounts === 'object') {
        setFileCounts(payload.indexedFileCounts as Record<string, number>);
      }
      setSlackOAuthUrl(
        typeof payload.slackOAuthInstallUrl === 'string' ? payload.slackOAuthInstallUrl : null,
      );
    } catch {
      // Ignore uninitialized API client in isolated tests.
    }
  }, [nonprofitId]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const activeMeta = PROVIDERS.find((p) => p.key === selected) ?? PROVIDERS[0];

  const handleConnect = async () => {
    if (!nonprofitId || !token.trim()) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const { data, error } = await api.invoke('phil', {
        action: 'policy-hub-connect',
        nonprofitId,
        provider: selected,
        accessToken: token.trim(),
        ...(selected === 'confluence'
          ? { baseUrl: baseUrl.trim(), email: email.trim() || undefined }
          : {}),
      });
      const payload = (data ?? {}) as Record<string, unknown>;
      if (error || payload.ok === false) {
        const msg =
          (error as { message?: string } | null)?.message ??
          (typeof payload.error === 'string' ? payload.error : 'Connection failed.');
        setStatusNote(msg);
        return;
      }
      setToken('');
      setStatusNote(`${activeMeta.label} connected and encrypted in Vault.`);
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (provider: PolicyProviderKey) => {
    if (!nonprofitId) return;
    setBusy(true);
    setStatusNote(null);
    try {
      const { data, error } = await api.invoke('phil', {
        action: 'policy-hub-sync',
        nonprofitId,
        provider,
      });
      const payload = (data ?? {}) as Record<string, unknown>;
      if (error || payload.ok === false) {
        const msg =
          (error as { message?: string } | null)?.message ??
          (typeof payload.error === 'string' ? payload.error : 'Policy sync failed.');
        setStatusNote(msg);
        return;
      }
      const docsCount = typeof payload.documentsSynced === 'number' ? payload.documentsSynced : 0;
      const chunksCount = typeof payload.chunksWritten === 'number' ? payload.chunksWritten : 0;
      setStatusNote(
        `Synced ${docsCount} policy documents (${chunksCount} cited chunks) from ${provider}.`,
      );
      await refreshStatus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup title="Live Policy Knowledge Hub (Slack, Notion, Confluence, SharePoint)">
      {PROVIDERS.map((p, idx) => {
        const isConnected = connectedSet[p.key] === true;
        const count = fileCounts[p.key] ?? 0;
        return (
          <SettingsRow
            key={p.key}
            first={idx === 0}
            label={p.label}
            description={`${isConnected ? 'Connected' : 'Not connected'} · ${count} indexed policy ${count === 1 ? 'doc' : 'docs'}`}
            control={
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  style={STAKEHOLDER_PILL_BTN_STYLE}
                  onClick={() => setSelected(p.key)}
                >
                  Configure
                </button>
                {isConnected && (
                  <button
                    type="button"
                    style={STAKEHOLDER_PILL_BTN_STYLE}
                    disabled={busy || !nonprofitId}
                    onClick={() => void handleSync(p.key)}
                  >
                    Sync now
                  </button>
                )}
              </div>
            }
          />
        );
      })}

      <SettingsRow
        stack
        label={`Connect ${activeMeta.label}`}
        description={activeMeta.hint}
        control={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
            {selected === 'slack' && (
              <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                <div>Events URL: https://mindlight.studio/api/v1/slack/events</div>
                <div>Interactivity URL: https://mindlight.studio/api/v1/slack/interactions</div>
                {slackOAuthUrl && (
                  <a
                    href={slackOAuthUrl}
                    style={{ ...STAKEHOLDER_PILL_BTN_STYLE, display: 'inline-block', marginTop: 6 }}
                  >
                    Install Mind Light Slack App (OAuth)
                  </a>
                )}
              </div>
            )}

            {selected === 'confluence' && (
              <>
                <input
                  aria-label="Confluence site URL"
                  placeholder="https://your-org.atlassian.net"
                  style={STAKEHOLDER_INPUT_STYLE}
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                />
                <input
                  aria-label="Confluence account email"
                  placeholder="admin@your-org.org (optional for OAuth)"
                  style={STAKEHOLDER_INPUT_STYLE}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </>
            )}

            <input
              type="password"
              aria-label={activeMeta.tokenLabel}
              placeholder={activeMeta.tokenLabel}
              style={STAKEHOLDER_INPUT_STYLE}
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />

            <div>
              <button
                type="button"
                style={STAKEHOLDER_PRIMARY_BTN_STYLE}
                disabled={busy || !nonprofitId || !token.trim()}
                onClick={() => void handleConnect()}
              >
                {busy ? 'Working...' : `Save & Verify ${activeMeta.label}`}
              </button>
            </div>

            {statusNote && (
              <div role="status" aria-live="polite" style={{ fontSize: 12.5 }}>
                {statusNote}
              </div>
            )}
          </div>
        }
      />
    </SettingsGroup>
  );
}
