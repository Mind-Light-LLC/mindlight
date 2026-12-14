import { useRef, type KeyboardEvent } from 'react';
import { LayoutTemplate, Sparkles } from 'lucide-react';
import type { GenesisMode } from './genesisTypes';
import styles from './genesis.module.css';

export interface GenesisTabsProps {
  value: GenesisMode;
  onChange: (mode: GenesisMode) => void;
  label?: string;
  storeEnabled: boolean;
}

const TABS: readonly { value: GenesisMode; label: string; Icon: typeof Sparkles }[] = [
  { value: 'describe', label: 'Describe it', Icon: Sparkles },
  { value: 'store', label: 'Start from one', Icon: LayoutTemplate },
];

export function GenesisTabs({
  value,
  onChange,
  label = 'How to start',
  storeEnabled,
}: GenesisTabsProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (!storeEnabled) return null;

  const focusTab = (index: number) => {
    const next = TABS[index];
    if (!next) return;
    onChange(next.value);
    buttonRefs.current[index]?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = TABS.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusTab((index + 1) % count);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      focusTab((index - 1 + count) % count);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusTab(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusTab(count - 1);
    }
  };

  return (
    <div role="tablist" aria-label={label} className={styles.tabs} data-testid="genesis-tablist">
      {TABS.map((tab, index) => {
        const selected = tab.value === value;
        const Icon = tab.Icon;
        return (
          <button
            key={tab.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            id={`genesis-tab-${tab.value}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`genesis-panel-${tab.value}`}
            tabIndex={selected ? 0 : -1}
            className={selected ? `${styles.tab} ${styles.tabOn}` : styles.tab}
            data-testid={`genesis-tab-${tab.value}`}
            onClick={() => onChange(tab.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <Icon size={13} aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
