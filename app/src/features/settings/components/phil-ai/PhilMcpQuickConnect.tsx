import React, { useState } from 'react';

type AgentClientId = 'claude_code' | 'cursor_desktop' | 'codex';

export interface PhilMcpQuickConnectProps {
  mcpUrl: string;
  secretKey?: string | null;
}

export function buildMcpClientSnippet(
  client: AgentClientId,
  mcpUrl: string,
  secretKey?: string | null,
): string {
  const token = secretKey && secretKey.trim().length > 0 ? secretKey.trim() : 'YOUR_MINDLIGHT_KEY';
  if (client === 'claude_code') {
    return `claude mcp add --transport http mindlight ${mcpUrl} --header "Authorization: Bearer ${token}"`;
  }
  if (client === 'codex') {
    return `[mcp_servers.mindlight]\nurl = "${mcpUrl}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`;
  }
  return JSON.stringify(
    {
      mcpServers: {
        mindlight: {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );
}

const CLIENT_TABS: ReadonlyArray<{ id: AgentClientId; label: string }> = [
  { id: 'claude_code', label: 'Claude Code' },
  { id: 'cursor_desktop', label: 'Cursor / Claude Desktop' },
  { id: 'codex', label: 'Codex' },
];

export const PhilMcpQuickConnect: React.FC<PhilMcpQuickConnectProps> = ({ mcpUrl, secretKey }) => {
  const [client, setClient] = useState<AgentClientId>('claude_code');
  const [copied, setCopied] = useState(false);

  const snippet = buildMcpClientSnippet(client, mcpUrl, secretKey);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid="phil-mcp-quick-connect"
      style={{
        marginTop: '0.65rem',
        borderRadius: 10,
        border: '1px solid var(--ml-color-border-subtle)',
        background: 'var(--ml-color-surface-muted)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: '0.45rem 0.65rem',
          background: 'var(--ml-color-bg-muted)',
          borderBottom: '1px solid var(--ml-color-border-subtle)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {CLIENT_TABS.map((tab) => {
            const active = client === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setClient(tab.id)}
                data-testid={`mcp-tab-${tab.id}`}
                style={{
                  padding: '3px 9px',
                  borderRadius: 6,
                  border: active
                    ? '1px solid var(--ml-color-border-strong)'
                    : '1px solid var(--ml-color-border-subtle)',
                  background: active
                    ? 'var(--ml-glass-button-gold-bg)'
                    : 'var(--ml-color-surface-card)',
                  color: active
                    ? 'var(--ml-glass-button-gold-ink)'
                    : 'var(--ml-color-text-primary)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          data-testid="mcp-copy-snippet-btn"
          style={{
            padding: '3px 9px',
            borderRadius: 6,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-surface-card)',
            color: 'var(--ml-color-text-primary)',
            fontSize: '0.7rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {copied ? 'Copied' : 'Copy setup'}
        </button>
      </div>
      <pre
        style={{
          margin: 0,
          padding: '0.6rem 0.75rem',
          fontSize: '0.71rem',
          lineHeight: 1.45,
          overflowX: 'auto',
          color: 'var(--ml-color-text-primary)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        }}
      >
        <code>{snippet}</code>
      </pre>
    </div>
  );
};
