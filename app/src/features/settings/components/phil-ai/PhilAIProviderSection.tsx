import React, { useCallback, useEffect, useState } from 'react';
import {
  byokProviderDisplayLabel,
  clearLocalByokConfig,
  fetchPhilWorkspaceAiMode,
  isDeploymentPlainModeLocked,
  readLocalByokConfig,
  saveLocalByokConfig,
  savePhilWorkspaceAiMode,
  type PhilByokProviderId,
  type PhilWorkspaceAiMode,
} from '@api';
import { useToast } from '@components/ui/Toast';
import { SettingsSection } from '../../shell';

interface PhilAIProviderSectionProps {
  nonprofitId?: string;
  canManage: boolean;
}

const MODE_CARDS: ReadonlyArray<{
  id: PhilWorkspaceAiMode;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'managed',
    title: 'Mind Light Phil',
    subtitle: 'Default assistant included with your workspace.',
  },
  {
    id: 'byok',
    title: 'Bring Your Own Key',
    subtitle: 'Use your own Claude, OpenAI, or OpenRouter key inside Mind Light chat.',
  },
  {
    id: 'mcp_only',
    title: 'Outside Agent Only',
    subtitle: 'Hide Mind Light chat and connect Claude Code, Cursor, or ChatGPT via MCP.',
  },
  {
    id: 'plain',
    title: 'Plain Mode (No AI)',
    subtitle: 'Turn off all AI chat while keeping grants, finances, donors, and approvals.',
  },
];

export const PhilAIProviderSection: React.FC<PhilAIProviderSectionProps> = ({
  nonprofitId,
  canManage,
}) => {
  const toast = useToast();
  const lockedPlain = isDeploymentPlainModeLocked();
  const [mode, setMode] = useState<PhilWorkspaceAiMode>(lockedPlain ? 'plain' : 'managed');
  const [savingMode, setSavingMode] = useState(false);

  const existingByok = readLocalByokConfig();
  const [provider, setProvider] = useState<PhilByokProviderId>(
    existingByok?.provider ?? 'anthropic',
  );
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(existingByok?.model ?? '');
  const [hasSavedKey, setHasSavedKey] = useState(Boolean(existingByok));

  useEffect(() => {
    if (!nonprofitId || lockedPlain) return undefined;
    let cancelled = false;
    void fetchPhilWorkspaceAiMode(nonprofitId).then((loaded) => {
      if (!cancelled) setMode(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [lockedPlain, nonprofitId]);

  const handleSelectMode = useCallback(
    async (next: PhilWorkspaceAiMode) => {
      if (!nonprofitId || lockedPlain || !canManage || savingMode || next === mode) return;
      const prev = mode;
      setMode(next);
      setSavingMode(true);
      try {
        const saved = await savePhilWorkspaceAiMode(nonprofitId, next);
        setMode(saved);
        toast.success(`Workspace AI mode set to ${saved.replace('_', ' ')}.`);
      } catch {
        setMode(prev);
        toast.error('Could not save workspace AI mode.');
      } finally {
        setSavingMode(false);
      }
    },
    [canManage, lockedPlain, mode, nonprofitId, savingMode, toast],
  );

  const handleSaveByok = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      saveLocalByokConfig({
        provider,
        apiKey: apiKeyInput,
        ...(modelInput.trim() ? { model: modelInput.trim() } : {}),
      });
      setApiKeyInput('');
      setHasSavedKey(true);
      toast.success(`${byokProviderDisplayLabel(provider)} key saved on this browser.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid API key.');
    }
  };

  const handleClearByok = () => {
    clearLocalByokConfig();
    setHasSavedKey(false);
    setApiKeyInput('');
    toast.success('Removed local API key from this browser.');
  };

  if (!nonprofitId) return null;

  return (
    <SettingsSection
      title="Workspace AI engine"
      description="Choose managed Phil, your own Claude or OpenAI key, an outside coding agent, or Plain Mode."
    >
      <div style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          role="radiogroup"
          aria-label="Workspace AI engine"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          {MODE_CARDS.map((card) => {
            const active = mode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={lockedPlain || !canManage || savingMode}
                data-testid={`ai-mode-option-${card.id}`}
                onClick={() => void handleSelectMode(card.id)}
                style={{
                  textAlign: 'left',
                  padding: '0.8rem 0.9rem',
                  borderRadius: 10,
                  border: active
                    ? '1.5px solid var(--ml-color-border-strong)'
                    : '1px solid var(--ml-color-border-subtle)',
                  background: active
                    ? 'var(--ml-color-surface-muted)'
                    : 'var(--ml-color-surface-card)',
                  cursor: lockedPlain || !canManage ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-primary)',
                  }}
                >
                  {card.title}
                </span>
                <span
                  style={{
                    fontSize: '0.74rem',
                    lineHeight: 1.45,
                    color: 'var(--ml-color-text-muted)',
                  }}
                >
                  {card.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {mode === 'byok' ? (
          <form
            onSubmit={handleSaveByok}
            data-testid="byok-key-form"
            style={{
              marginTop: 4,
              padding: '0.9rem',
              borderRadius: 10,
              background: 'var(--ml-color-surface-muted)',
              border: '1px solid var(--ml-color-border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: 'var(--ml-color-text-primary)' }}>
                  Provider
                </span>
                <div role="group" aria-label="BYOK Provider" style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      ['anthropic', 'Claude'],
                      ['openai', 'OpenAI'],
                      ['openrouter', 'OpenRouter'],
                    ] as const
                  ).map(([id, label]) => {
                    const selected = provider === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setProvider(id)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: selected
                            ? '1px solid var(--ml-color-border-strong)'
                            : '1px solid var(--ml-color-border-subtle)',
                          background: selected
                            ? 'var(--ml-glass-button-gold-bg)'
                            : 'var(--ml-color-surface-card)',
                          color: selected
                            ? 'var(--ml-glass-button-gold-ink)'
                            : 'var(--ml-color-text-primary)',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label
                style={{
                  flex: 1,
                  minWidth: 200,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  fontSize: 12,
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--ml-color-text-primary)' }}>
                  API key (stored only on this browser)
                </span>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(ev) => setApiKeyInput(ev.target.value)}
                  placeholder={hasSavedKey ? 'Key saved (paste to replace)' : 'Paste key'}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--ml-color-border-subtle)',
                    background: 'var(--ml-color-surface-card)',
                    color: 'var(--ml-color-text-primary)',
                    fontSize: 13,
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: 'var(--ml-color-text-primary)' }}>
                  Optional model
                </span>
                <input
                  type="text"
                  value={modelInput}
                  onChange={(ev) => setModelInput(ev.target.value)}
                  placeholder={provider === 'openai' ? 'gpt-5.1' : 'claude-sonnet-4-5'}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--ml-color-border-subtle)',
                    background: 'var(--ml-color-surface-card)',
                    color: 'var(--ml-color-text-primary)',
                    fontSize: 13,
                  }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="submit"
                style={{
                  padding: '6px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--ml-color-border-strong)',
                  background: 'var(--ml-glass-button-gold-bg)',
                  color: 'var(--ml-glass-button-gold-ink)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Save key
              </button>
              {hasSavedKey ? (
                <button
                  type="button"
                  onClick={handleClearByok}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--ml-color-border-subtle)',
                    background: 'var(--ml-color-surface-card)',
                    color: 'var(--ml-color-text-primary)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Clear key
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
      </div>
    </SettingsSection>
  );
};
