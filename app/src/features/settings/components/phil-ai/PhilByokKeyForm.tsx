import React from 'react';
import type { PhilByokProviderId } from '@api';

export interface PhilByokKeyFormProps {
  provider: PhilByokProviderId;
  onSelectProvider: (provider: PhilByokProviderId) => void;
  apiKeyInput: string;
  onChangeApiKey: (val: string) => void;
  modelInput: string;
  onChangeModel: (val: string) => void;
  hasSavedKey: boolean;
  onSave: (e: React.FormEvent) => void;
  onClear: () => void;
}

const PROVIDERS: ReadonlyArray<readonly [PhilByokProviderId, string]> = [
  ['anthropic', 'Claude'],
  ['openai', 'OpenAI'],
  ['openrouter', 'OpenRouter'],
];

const INPUT_STYLE: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-surface-card)',
  color: 'var(--ml-color-text-primary)',
  fontSize: 13,
};

const LABEL_TEXT_STYLE: React.CSSProperties = {
  fontWeight: 700,
  color: 'var(--ml-color-text-primary)',
};

export const PhilByokKeyForm: React.FC<PhilByokKeyFormProps> = ({
  provider,
  onSelectProvider,
  apiKeyInput,
  onChangeApiKey,
  modelInput,
  onChangeModel,
  hasSavedKey,
  onSave,
  onClear,
}) => (
  <form
    onSubmit={onSave}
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
        <span style={LABEL_TEXT_STYLE}>Provider</span>
        <div role="group" aria-label="BYOK Provider" style={{ display: 'flex', gap: 6 }}>
          {PROVIDERS.map(([id, label]) => {
            const selected = provider === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectProvider(id)}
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
        <span style={LABEL_TEXT_STYLE}>API key (stored only on this browser)</span>
        <input
          type="password"
          value={apiKeyInput}
          onChange={(ev) => onChangeApiKey(ev.target.value)}
          placeholder={hasSavedKey ? 'Key saved (paste to replace)' : 'Paste key'}
          style={INPUT_STYLE}
        />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
        <span style={LABEL_TEXT_STYLE}>Optional model</span>
        <input
          type="text"
          value={modelInput}
          onChange={(ev) => onChangeModel(ev.target.value)}
          placeholder={provider === 'openai' ? 'gpt-5.1' : 'claude-sonnet-4-5'}
          style={INPUT_STYLE}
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
          onClick={onClear}
          style={{
            ...INPUT_STYLE,
            padding: '6px 12px',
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
);
