import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  ConnectToolsFilterBar,
  ConnectToolsFooter,
  ConnectToolsHeader,
} from './ConnectToolsFilterBar';
import type { ConnectToolsFilterTab } from './connectToolsV8Data';

describe('ConnectToolsFilterBar and drawer chrome', () => {
  it('supports search input, keyboard arrow navigation across filter tabs, and header/footer actions', () => {
    const onClose = vi.fn();
    const onToggleVault = vi.fn();
    const onDone = vi.fn();

    const Harness = () => {
      const [query, setQuery] = useState('');
      const [tab, setTab] = useState<ConnectToolsFilterTab>('recommended');
      return (
        <div>
          <ConnectToolsHeader onClose={onClose} />
          <ConnectToolsFilterBar
            query={query}
            onQueryChange={setQuery}
            activeFilter={tab}
            onFilterChange={setTab}
          />
          <ConnectToolsFooter
            hasAnyConnected={true}
            footerText="1 connected · Auto-synced every 15 min"
            activeView="tools"
            onToggleVault={onToggleVault}
            onDone={onDone}
          />
        </div>
      );
    };

    render(<Harness />);
    fireEvent.change(screen.getByTestId('connect-tools-search'), { target: { value: 'Monday' } });
    expect(screen.getByTestId('connect-tools-search')).toHaveValue('Monday');

    const recTab = screen.getByTestId('connect-tools-filter-recommended');
    expect(recTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(recTab, { key: 'ArrowRight' });
    expect(screen.getByTestId('connect-tools-filter-all')).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByTestId('connect-tools-close-btn'));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId('connect-tools-open-vault-btn'));
    expect(onToggleVault).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId('connect-tools-done-btn'));
    expect(onDone).toHaveBeenCalledOnce();
  });
});
