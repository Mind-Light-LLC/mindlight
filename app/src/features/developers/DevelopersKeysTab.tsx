import React, { useCallback, useEffect, useRef, useState } from 'react';
import { developerApi, type DeveloperApiKey } from '@api';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import CustomSelect from '@components/ui/CustomSelect';
import { KeyTable, SecretReveal } from './DevelopersKeyParts';
import { READ_SCOPE, STAGE_SCOPE, errorText } from './developersFormat';
import {
  API_DOCS_URL,
  DEV_THEME,
  buttonStyle,
  fieldStyle,
  mutedText,
  primaryButtonStyle,
} from './developersStyles';

type Props = { nonprofitId: string; canManage: boolean };
type Access = 'read' | 'stage';
type Reveal = { secret: string; title: string; detail?: string };

const ACCESS_OPTIONS = [
  { value: 'read', label: 'Read' },
  { value: 'stage', label: 'Read and propose changes' },
];

/** REST API keys are the org's MCP keys (`mcp:read`, optionally `mcp:stage`). */
const isApiKey = (key: DeveloperApiKey) => key.scopes.includes(READ_SCOPE);

export function DevelopersKeysTab({ nonprofitId, canManage }: Props) {
  const confirm = useConfirmDialog();
  const request = useRef(0);
  const [keys, setKeys] = useState<DeveloperApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [access, setAccess] = useState<Access>('read');
  const [reveal, setReveal] = useState<Reveal | null>(null);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setLoadError(null);
    const result = await developerApi.listApiKeys(nonprofitId);
    if (current !== request.current) return;
    if (result.data) setKeys(result.data.filter(isApiKey));
    else setLoadError(errorText(result.error, 'Could not load keys.'));
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    setReveal(null);
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const create = () =>
    run(async () => {
      const trimmed = name.trim();
      if (!trimmed) {
        setActionError('Name the key before creating it.');
        return;
      }
      setReveal(null);
      const scopes = access === 'stage' ? [READ_SCOPE, STAGE_SCOPE] : [READ_SCOPE];
      const result = await developerApi.createApiKey({ nonprofitId, name: trimmed, scopes });
      if (!result.data) {
        setActionError(errorText(result.error, 'Could not create the key.'));
        return;
      }
      setReveal({ secret: result.data.apiKey, title: `Your new key "${trimmed}"` });
      setName('');
      await load();
    });

  const rotate = (key: DeveloperApiKey) =>
    run(async () => {
      const label = key.name || 'Unnamed key';
      const approved = await confirm({
        title: `Rotate ${label}?`,
        message:
          'A new key with the same access is created and this one stops working immediately. Update every app that uses it.',
        confirmLabel: 'Rotate',
        variant: 'warning',
      });
      if (!approved) return;
      setReveal(null);
      const result = await developerApi.rotateApiKey({ nonprofitId, keyId: key.id });
      if (!result.data) {
        setActionError(errorText(result.error, 'Could not rotate the key.'));
        return;
      }
      setReveal({
        secret: result.data.apiKey,
        title: `Replacement for "${label}"`,
        detail: result.data.message || 'The old key was revoked.',
      });
      await load();
    });

  const revoke = (key: DeveloperApiKey) =>
    run(async () => {
      const label = key.name || 'Unnamed key';
      const approved = await confirm({
        title: `Revoke ${label}?`,
        message: 'This key stops working immediately. This cannot be undone.',
        confirmLabel: 'Revoke',
        variant: 'danger',
      });
      if (!approved) return;
      const result = await developerApi.revokeApiKey({ nonprofitId, keyId: key.id });
      if (result.error) {
        setActionError(errorText(result.error, 'Could not revoke the key.'));
        return;
      }
      await load();
    });

  return (
    <div style={{ display: 'grid', gap: '0.85rem' }}>
      <p style={mutedText}>
        Keys call the REST API at <code>{API_DOCS_URL}</code> as the person who created them. Send
        the key as a Bearer token. Donor records are never available.
      </p>

      {canManage ? (
        <form
          aria-label="Create API key"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'flex-end' }}
        >
          <label
            style={{ display: 'grid', gap: '0.25rem', fontSize: '0.72rem', flex: '1 1 12rem' }}
          >
            Key name
            <input
              value={name}
              maxLength={80}
              placeholder="Reporting dashboard"
              onChange={(event) => setName(event.target.value)}
              style={fieldStyle}
            />
          </label>
          <div style={{ display: 'grid', gap: '0.25rem', fontSize: '0.72rem' }}>
            <span aria-hidden>Access</span>
            <CustomSelect
              aria-label="Access"
              value={access}
              options={ACCESS_OPTIONS}
              onChange={(event) => setAccess(event.target.value === 'stage' ? 'stage' : 'read')}
            />
          </div>
          <button type="submit" disabled={busy} style={primaryButtonStyle}>
            Create key
          </button>
        </form>
      ) : (
        <p style={mutedText}>An organization administrator creates, rotates and revokes keys.</p>
      )}

      {actionError && (
        <p role="alert" style={{ ...mutedText, color: DEV_THEME.danger }}>
          {actionError}
        </p>
      )}
      {reveal && <SecretReveal {...reveal} onDismiss={() => setReveal(null)} />}

      {loading && (
        <p role="status" style={mutedText}>
          Loading keys…
        </p>
      )}
      {!loading && loadError && (
        <p role="alert" style={{ ...mutedText, color: DEV_THEME.danger }}>
          {loadError}{' '}
          <button type="button" style={buttonStyle} onClick={() => void load()}>
            Retry loading keys
          </button>
        </p>
      )}
      {!loading && !loadError && keys.length === 0 && (
        <p style={mutedText}>No API keys yet. Create one to start calling the API.</p>
      )}
      {!loading && !loadError && keys.length > 0 && (
        <KeyTable
          keys={keys}
          canManage={canManage}
          busy={busy}
          onRotate={(key) => void rotate(key)}
          onRevoke={(key) => void revoke(key)}
        />
      )}
    </div>
  );
}
