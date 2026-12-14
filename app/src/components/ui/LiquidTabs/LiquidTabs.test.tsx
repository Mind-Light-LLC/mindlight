import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Brain } from 'lucide-react';

import { LiquidTabs } from './LiquidTabs';

const tabs = [
  { key: 'a', label: 'Alpha' },
  { key: 'b', label: 'Beta' },
  { key: 'c', label: 'Gamma', disabled: true },
];

describe('LiquidTabs', () => {
  it('marks the active tab selected and others not', () => {
    render(
      <LiquidTabs
        tabs={tabs}
        activeKey="a"
        onSelect={() => {}}
        accentHex="#9B59B6"
        ariaLabel="Lens"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Alpha' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected')).toBe('false');
  });

  it('colours the active label with the accent, and with activeColor when given', () => {
    const { unmount } = render(
      <LiquidTabs tabs={tabs} activeKey="a" onSelect={() => {}} accentHex="#9B59B6" />,
    );
    expect(screen.getByRole('tab', { name: 'Alpha' }).style.color).toBe('rgb(155, 89, 182)');
    unmount();

    render(
      <LiquidTabs
        tabs={tabs}
        activeKey="a"
        onSelect={() => {}}
        accentHex="#9B59B6"
        activeColor="#ffffff"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Alpha' }).style.color).toBe('rgb(255, 255, 255)');
  });

  it('calls onSelect with the tab key on click', () => {
    const onSelect = vi.fn();
    render(<LiquidTabs tabs={tabs} activeKey="a" onSelect={onSelect} accentHex="#9B59B6" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('does not select a disabled tab', () => {
    const onSelect = vi.fn();
    render(<LiquidTabs tabs={tabs} activeKey="a" onSelect={onSelect} accentHex="#9B59B6" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Gamma' }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders a single tab without crashing', () => {
    render(
      <LiquidTabs
        tabs={[{ key: 'only', label: 'Only' }]}
        activeKey="only"
        onSelect={() => {}}
        accentHex="#9B59B6"
      />,
    );
    expect(screen.getByRole('tab', { name: 'Only' })).toBeTruthy();
  });

  it('renders zero tabs without crashing', () => {
    render(<LiquidTabs tabs={[]} activeKey="none" onSelect={() => {}} accentHex="#9B59B6" />);
    expect(screen.getByRole('tablist')).toBeTruthy();
  });

  it('renders an optional per-tab icon and wires aria-controls and ids', () => {
    render(
      <LiquidTabs
        tabs={[{ key: 'a', label: 'Alpha', icon: Brain, id: 'tab-a', controls: 'panel-a' }]}
        activeKey="a"
        onSelect={() => {}}
        accentHex="#9B59B6"
      />,
    );
    const tab = screen.getByRole('tab', { name: 'Alpha' });
    expect(tab.querySelector('svg')).not.toBeNull();
    expect(tab.getAttribute('id')).toBe('tab-a');
    expect(tab.getAttribute('aria-controls')).toBe('panel-a');
  });

  it('applies a roving tabindex: only the active tab is a tab stop', () => {
    render(<LiquidTabs tabs={tabs} activeKey="a" onSelect={() => {}} accentHex="#9B59B6" />);
    expect(screen.getByRole('tab', { name: 'Alpha' }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('tab', { name: 'Beta' }).getAttribute('tabindex')).toBe('-1');
  });

  it('moves selection with ArrowRight and ArrowLeft, skipping disabled tabs with wraparound', () => {
    const onSelect = vi.fn();
    render(<LiquidTabs tabs={tabs} activeKey="b" onSelect={onSelect} accentHex="#9B59B6" />);
    // Gamma is disabled, so ArrowRight from Beta wraps to Alpha.
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Beta' }), { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Beta' }), { key: 'ArrowLeft' });
    expect(onSelect).toHaveBeenLastCalledWith('a');
  });

  it('jumps to the first and last enabled tab with Home and End', () => {
    const onSelect = vi.fn();
    render(<LiquidTabs tabs={tabs} activeKey="b" onSelect={onSelect} accentHex="#9B59B6" />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Beta' }), { key: 'Home' });
    expect(onSelect).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Alpha' }), { key: 'End' });
    // Gamma is disabled; the last enabled tab is Beta.
    expect(onSelect).toHaveBeenLastCalledWith('b');
  });
});

describe('LiquidTabs plate', () => {
  it('reads its plate from the scene-aware glass tier, not a light literal', () => {
    render(
      <LiquidTabs
        tabs={[{ key: 'a', label: 'A' }]}
        activeKey="a"
        onSelect={vi.fn()}
        accentHex="#9B59B6"
      />,
    );
    const list = screen.getByRole('tablist');
    // It must resolve THROUGH the variable, which theme-contract.css redefines
    // for the evening and dark scenes. The light value inside the var() is the
    // no-provider fallback and is meant to be there; what broke the dark
    // surfaces was that value being the whole declaration, unreachable by any
    // theme.
    expect(list.style.background).toContain('var(--ml-glass-chrome-bg');
    expect(list.style.border).toContain('var(--ml-glass-chrome-border');
  });

  it('still lets a caller override the plate', () => {
    render(
      <LiquidTabs
        tabs={[{ key: 'a', label: 'A' }]}
        activeKey="a"
        onSelect={vi.fn()}
        accentHex="#9B59B6"
        style={{ background: 'transparent' }}
      />,
    );
    expect(screen.getByRole('tablist').style.background).toBe('transparent');
  });
});
