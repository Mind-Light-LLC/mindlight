import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConnectSourceCTA from './ConnectSourceCTA';
import { DASHBOARD_NAV_EVENT as PHIL_UI_ACTION_EVENT } from '@lib/dashboardNavigation';

/**
 * The destination IS the feature. Before this component there were fourteen
 * connect affordances and ten of them did not reach Settings > Integrations,
 * so these assertions are on the target tab rather than on the markup.
 */

describe('ConnectSourceCTA', () => {
  let seen: string[];
  let listener: (e: Event) => void;

  beforeEach(() => {
    seen = [];
    listener = (e: Event) => {
      const action = (e as CustomEvent<{ action?: { modeKey?: string } }>).detail?.action;
      if (action?.modeKey) seen.push(action.modeKey);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, listener);
  });

  afterEach(() => {
    window.removeEventListener(PHIL_UI_ACTION_EVENT, listener);
  });

  it('routes to Settings > Integrations, not the finance tab', () => {
    render(<ConnectSourceCTA label="Connect books or bank" />);
    fireEvent.click(screen.getByRole('button', { name: /connect books or bank/i }));
    expect(seen).toEqual(['settings:integrations']);
  });

  it('routes from the solid variant too', () => {
    render(<ConnectSourceCTA label="Connect a bank account" variant="solid" />);
    fireEvent.click(screen.getByRole('button', { name: /connect a bank account/i }));
    expect(seen).toEqual(['settings:integrations']);
  });

  it('prefers an explicit onNavigate when the caller already holds one', () => {
    const onNavigate = vi.fn();
    render(<ConnectSourceCTA label="Connect a CRM" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: /connect a crm/i }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);
  });

  it('renders the reason beside the control rather than swallowing it', () => {
    render(<ConnectSourceCTA reason="No chart of accounts yet." label="Connect your books" />);
    expect(screen.getByText(/No chart of accounts yet\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: /connect your books/i })).toBeTruthy();
  });
});
