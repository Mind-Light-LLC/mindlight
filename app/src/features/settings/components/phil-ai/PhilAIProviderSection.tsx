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
import { PhilByokKeyForm } from './PhilByokKeyForm';

interface PhilAIProviderSectionProps {
  nonprofitId?: string;
  canManage: boolean;
}

const MODE_CARDS: ReadonlyArray<{ id: PhilWorkspaceAiMode; title: string; subtitle: string }> = [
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
          <PhilByokKeyForm
            provider={provider}
            onSelectProvider={setProvider}
            apiKeyInput={apiKeyInput}
            onChangeApiKey={setApiKeyInput}
            modelInput={modelInput}
            onChangeModel={setModelInput}
            hasSavedKey={hasSavedKey}
            onSave={handleSaveByok}
            onClear={handleClearByok}
          />
        ) : null}
      </div>
    </SettingsSection>
  );
};
