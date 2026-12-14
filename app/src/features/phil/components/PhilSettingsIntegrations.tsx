import { neutralGlass } from '@styles/accentGlass';
import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Trash2, Plus } from 'lucide-react';
import { intelligenceApi } from '@api';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { SectionHeader, SettingRow } from './PhilSettingsControls';
import { PhilSettingsAgentAccess } from './PhilSettingsAgentAccess';
import type { PhilContextBundleV1 } from '@/types/philContextBundle';

type PhilSettingsIntegrationsProps = {
  nonprofitId: string | undefined;
  activeConversationId: string | null;
};

export function PhilSettingsIntegrations({
  nonprofitId,
  activeConversationId,
}: PhilSettingsIntegrationsProps) {
  const alertDialog = useAlertDialog();
  const confirm = useConfirmDialog();
  const [subs, setSubs] = useState<
    Array<{
      id: string;
      url: string;
      event_types: string[];
      enabled: boolean;
      created_at: string;
    }>
  >([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newWhSecret, setNewWhSecret] = useState<string | null>(null);
  const [whUrl, setWhUrl] = useState('');

  const load = useCallback(async () => {
    if (!nonprofitId) return;
    setLoadError(null);
    try {
      const result = await intelligenceApi.listPhilWebhookSubscriptions(nonprofitId);
      if (result.error) throw result.error;
      const rows = (result.data as { subscriptions?: typeof subs } | null)?.subscriptions;
      if (!Array.isArray(rows)) throw new Error('The webhook list was incomplete.');
      setSubs(rows);
    } catch (cause) {
      setSubs([]);
      setLoadError(
        cause instanceof Error ? cause.message : 'Could not load webhooks. Please retry.',
      );
    }
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  const copyBundle = async () => {
    if (!nonprofitId) return;
    const res = await intelligenceApi.getPhilContextBundle({
      nonprofitId,
      conversationId: activeConversationId,
    });
    if (res.error) {
      await alertDialog({
        title: 'Something went wrong',
        message: res.error.message,
        variant: 'error',
      });
      return;
    }
    const payload = res.data as { bundle: PhilContextBundleV1; schemaVersion: string };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    } catch {
      await alertDialog({
        title: 'Copy failed',
        message: 'The context bundle could not be copied. Check clipboard access and retry.',
        variant: 'error',
      });
      return;
    }
    await alertDialog({
      title: 'Copied',
      message: 'Phil context bundle copied to clipboard (JSON).',
      variant: 'success',
    });
  };

  if (!nonprofitId) {
    return null;
  }

  return (
    <>
      <SectionHeader>Integrations &amp; API</SectionHeader>
      <p
        style={{
          fontSize: '0.72rem',
          color: 'var(--ml-color-text-primary, #6b7280)',
          margin: '0 0 0.6rem',
          lineHeight: 1.4,
        }}
      >
        Copy a Phil context bundle or manage webhook subscriptions. Agent access is controlled
        separately below.
      </p>
      {loadError ? (
        <p
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-danger-ink, #b45309)',
          }}
        >
          {loadError}
        </p>
      ) : null}

      <SettingRow
        icon={Link2}
        label="Copy context bundle"
        description="Current thread (if any) + last model run. JSON for Cursor, n8n, or support."
      >
        <button
          type="button"
          onClick={() => void copyBundle()}
          style={{
            padding: '0.45rem 0.75rem',
            borderRadius: '12px',
            border: '1px solid rgba(212, 175, 55, 0.35)',
            background: 'rgba(212, 175, 55, 0.12)',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Copy JSON
        </button>
      </SettingRow>

      <PhilSettingsAgentAccess nonprofitId={nonprofitId} />

      <div style={{ marginTop: '1rem' }} />

      {newWhSecret ? (
        <div
          style={{
            fontSize: '0.65rem',
            color: 'var(--ml-color-text-primary, #1e40af)',
            background: 'rgba(59, 130, 246, 0.1)',
            padding: '0.5rem 0.6rem',
            borderRadius: '10px',
            marginBottom: '0.5rem',
            wordBreak: 'break-all',
          }}
        >
          Webhook signing secret (HMAC): {newWhSecret}
        </div>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
        <input
          type="url"
          value={whUrl}
          onChange={(e) => setWhUrl(e.target.value)}
          placeholder="https://example.com/mindlight-webhook"
          style={{
            flex: 1,
            minWidth: '200px',
            padding: '0.45rem 0.6rem',
            borderRadius: '10px',
            border: '1px solid rgba(0,0,0,0.1)',
            fontSize: '0.75rem',
          }}
        />
        <button
          type="button"
          onClick={async () => {
            if (!whUrl.trim()) {
              await alertDialog({
                title: 'URL required',
                message: 'Enter a URL.',
                variant: 'warning',
              });
              return;
            }
            const res = await intelligenceApi.createPhilWebhookSubscription({
              nonprofitId,
              url: whUrl.trim(),
            });
            if (res.error) {
              await alertDialog({
                title: 'Something went wrong',
                message: res.error.message,
                variant: 'error',
              });
              return;
            }
            const d = res.data as { signingSecret?: string };
            if (d?.signingSecret) setNewWhSecret(d.signingSecret);
            setWhUrl('');
            void load();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            padding: '0.45rem 0.7rem',
            borderRadius: '12px',
            border: '1px solid rgba(15, 23, 42, 0.1)',
            background: String(neutralGlass().background),
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Plus size={14} /> Add webhook
        </button>
      </div>

      <ul style={{ listStyle: 'none', margin: '0.5rem 0 0', padding: 0 }}>
        {subs.map((s) => (
          <li
            key={s.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              fontSize: '0.7rem',
              padding: '0.35rem 0',
              borderBottom: '1px solid rgba(0,0,0,0.04)',
            }}
          >
            <span style={{ wordBreak: 'break-all' }}>{s.url}</span>
            <button
              type="button"
              onClick={async () => {
                const confirmed = await confirm({
                  title: 'Delete this webhook?',
                  message: 'Delivery to this URL will stop immediately.',
                  confirmLabel: 'Delete',
                  variant: 'danger',
                });
                if (!confirmed) return;
                const res = await intelligenceApi.deletePhilWebhookSubscription({
                  nonprofitId,
                  subscriptionId: s.id,
                });
                if (res.error) {
                  await alertDialog({
                    title: 'Something went wrong',
                    message: res.error.message,
                    variant: 'error',
                  });
                }
                void load();
              }}
              style={{
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                color: 'var(--ml-color-border-subtle, #9ca3af)',
              }}
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
