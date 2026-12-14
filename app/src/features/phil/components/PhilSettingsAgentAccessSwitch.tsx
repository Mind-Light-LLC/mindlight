import React, { useCallback, useEffect, useRef, useState } from 'react';
import { intelligenceApi } from '@api';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import Checkbox from '@components/ui/Checkbox';

/**
 * The organization's switch for outside agents over MCP (MCP-03A). Off by
 * default; while it is off no agent can connect, even with a key. Rendered by
 * PhilSettingsAgentAccess for owners and admins only, and phil-ops refuses a
 * change from anyone else whatever this component shows.
 */

type Props = { nonprofitId: string };

const LOAD_FAILED = 'Could not check whether outside agents are on. Please retry.';
const SAVE_FAILED = 'Could not change the outside agents setting. Please retry.';

function messageOf(error: Error | null, fallback: string): string {
  return error?.message || fallback;
}

export function PhilSettingsAgentAccessSwitch({ nonprofitId }: Props) {
  const confirm = useConfirmDialog();
  const request = useRef(0);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError(null);
    setEnabled(null);
    try {
      const result = await intelligenceApi.getAgentAccess(nonprofitId);
      if (current !== request.current) return;
      if (result.error || !result.data) setError(messageOf(result.error, LOAD_FAILED));
      else setEnabled(result.data.enabled);
    } catch {
      if (current === request.current) setError(LOAD_FAILED);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const change = async (next: boolean) => {
    if (next) {
      const approved = await confirm({
        title: 'Turn on outside agents?',
        message:
          'Agents holding a key from this organization will be able to read approved parts of the record, and a stage key can propose changes for a person to approve. You can turn this off at any time.',
        confirmLabel: 'Turn on',
      });
      if (!approved) return;
    }
    const current = ++request.current;
    setSaving(true);
    setError(null);
    try {
      const result = await intelligenceApi.setAgentAccess({ nonprofitId, enabled: next });
      if (current !== request.current) return;
      if (result.error || !result.data) setError(messageOf(result.error, SAVE_FAILED));
      else setEnabled(result.data.enabled);
    } catch {
      if (current === request.current) setError(SAVE_FAILED);
    } finally {
      if (current === request.current) setSaving(false);
    }
  };

  let status: string | null = null;
  if (loading) status = 'Checking whether outside agents are on…';
  else if (enabled === true) status = 'On. Agents with a key from this organization can connect.';
  else if (enabled === false) status = 'Off. No agent can connect, even with a key.';

  return (
    <div style={{ margin: '0.25rem 0 0.75rem' }}>
      <label
        htmlFor="phil-agent-access-switch"
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}
      >
        <Checkbox
          id="phil-agent-access-switch"
          checked={enabled === true}
          disabled={loading || saving || enabled === null}
          onChange={(event) => void change(event.target.checked)}
        />
        <strong>Allow outside agents for this organization</strong>
      </label>
      {status && (
        <p role="status" style={{ fontSize: '0.72rem', margin: '0.3rem 0 0' }}>
          {status}
        </p>
      )}
      {error && (
        <p role="alert" style={{ fontSize: '0.72rem', margin: '0.3rem 0 0' }}>
          {error}{' '}
          {enabled === null && (
            <button type="button" onClick={() => void load()}>
              Retry
            </button>
          )}
        </p>
      )}
    </div>
  );
}
