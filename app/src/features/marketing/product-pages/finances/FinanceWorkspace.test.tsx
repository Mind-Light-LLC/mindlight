import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DAYS_CASH, FINANCE_TABS, NEEDS_YOU } from './financesData';
import FinanceWorkspace from './FinanceWorkspace';

describe('FinanceWorkspace', () => {
  beforeEach(() => {
    const matchMedia = (media: string) => ({ matches: true, media, addEventListener: vi.fn() });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  });

  it('renders days-cash overview, toggles action items, and switches workspace tabs', () => {
    render(<FinanceWorkspace />);

    expect(screen.getByTestId('days-cash').textContent).toBe(String(DAYS_CASH));
    const firstNeed = screen.getByRole('button', { name: NEEDS_YOU[0] });
    expect(firstNeed.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(firstNeed);
    expect(firstNeed.getAttribute('aria-pressed')).toBe('true');

    const spendingTab = screen.getByRole('tab', { name: FINANCE_TABS[2] });
    fireEvent.click(spendingTab);
    expect(spendingTab.getAttribute('aria-selected')).toBe('true');
  });
});
