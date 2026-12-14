import React, { useState } from 'react';
import { zIndex } from '@styles/tokens';

export interface TodayPhilBottomBarProps {
  onOpenPhil: () => void;
  philOpen: boolean;
}

interface QuickPromptChip {
  id: string;
  label: string;
  prompt: string;
}

const QUICK_PROMPT_CHIPS: readonly QuickPromptChip[] = [
  {
    id: 'obligations-30d',
    label: 'Obligations due in 30d',
    prompt: 'What grant or compliance obligations are due in the next 30 days?',
  },
  {
    id: 'restricted-funds',
    label: 'Restricted fund balances',
    prompt: 'Show our restricted fund balances and any upcoming grant spend deadlines.',
  },
  {
    id: 'export-record',
    label: 'Export portable record',
    prompt: 'Prepare a portable record export summary with citations.',
  },
];

export const PHIL_BOTTOM_BAR_HANDOFF_KEY = 'mindlight_phil_handoff';

function persistPromptHandoff(prompt: string): void {
  const trimmed = prompt.trim();
  if (!trimmed || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      PHIL_BOTTOM_BAR_HANDOFF_KEY,
      JSON.stringify({
        prompt: trimmed,
        source: 'today-bottom-bar',
        createdAt: Date.now(),
      }),
    );
    window.dispatchEvent(
      new CustomEvent('mindlight:phil-prompt', {
        detail: { prompt: trimmed, source: 'today-bottom-bar' },
      }),
    );
  } catch {
    // Ignore storage quota or private-browsing failures and still open Phil.
  }
}

const CHIP_STYLE: React.CSSProperties = {
  padding: '0.3rem 0.75rem',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-elev-2, var(--ml-color-surface-card))',
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.72rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export const TodayPhilBottomBar: React.FC<TodayPhilBottomBarProps> = ({ onOpenPhil, philOpen }) => {
  const [draft, setDraft] = useState('');

  if (philOpen) {
    return null;
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft.trim()) {
      persistPromptHandoff(draft);
      setDraft('');
    }
    onOpenPhil();
  };

  const handleChipClick = (chip: QuickPromptChip) => {
    persistPromptHandoff(chip.prompt);
    onOpenPhil();
  };

  return (
    <aside
      aria-label="Ask Phil composer"
      data-testid="today-phil-bar"
      style={{
        position: 'sticky',
        bottom: '1.5rem',
        zIndex: zIndex.sticky,
        width: 'min(720px, calc(100vw - 96px))',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
          {QUICK_PROMPT_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-testid={`phil-bottom-bar-chip-${chip.id}`}
              onClick={() => handleChipClick(chip)}
              style={CHIP_STYLE}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <span style={{ ...CHIP_STYLE, cursor: 'default', color: 'var(--ml-color-text-muted)' }}>
          Grounded in your record · Citations on
        </span>
      </div>

      <form
        data-testid="phil-bottom-bar-form"
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.5rem 0.65rem 0.5rem 0.9rem',
          borderRadius: '20px',
          border: '1px solid var(--ml-color-border-subtle)',
          background: 'var(--ml-elev-3, var(--ml-color-surface-card))',
          color: 'var(--ml-color-text-primary)',
        }}
      >
        <input
          type="text"
          data-testid="phil-bottom-bar-input"
          aria-label="Ask Phil anything from your record"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask Phil anything from your record, or say a task to build..."
          style={{
            minWidth: 0,
            flex: 1,
            border: 'none',
            background: 'transparent',
            color: 'var(--ml-color-text-primary)',
            fontSize: '0.84rem',
            fontWeight: 500,
            outline: 'none',
          }}
        />

        <button
          type="submit"
          data-testid="phil-bottom-bar-send"
          style={{
            padding: '0.4rem 0.85rem',
            borderRadius: '12px',
            border: 'none',
            background: 'var(--ml-color-accent-gold)',
            color: 'var(--ml-color-accent-gold-ink)',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Send ↑
        </button>
      </form>
    </aside>
  );
};
