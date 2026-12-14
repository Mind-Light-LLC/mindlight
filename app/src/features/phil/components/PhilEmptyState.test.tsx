import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilEmptyState } from './PhilEmptyState';
import { PhilHostWorkspaceProvider } from '../contexts/PhilHostWorkspaceContext';
import { PhilFirstTurnProvider } from '../contexts/PhilFirstTurnContext';
import { PHIL_PURPOSE_FALLBACK, philPurposeForTab } from '../shell/philWindowPurpose';

describe('PhilEmptyState', () => {
  it('renders the generic purpose copy outside any hosting window', () => {
    render(<PhilEmptyState />);
    expect(screen.getByText(PHIL_PURPOSE_FALLBACK.heading)).toBeInTheDocument();
    expect(screen.getByText(PHIL_PURPOSE_FALLBACK.detail)).toBeInTheDocument();
    // The capability-card wall is gone: no buttons, no sample prompts.
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('names the hosting window purpose from the host context, with no prop threading', () => {
    render(
      <PhilHostWorkspaceProvider modeKey="grants">
        <PhilEmptyState />
      </PhilHostWorkspaceProvider>,
    );
    const grants = philPurposeForTab('grants');
    expect(grants.heading).not.toBe(PHIL_PURPOSE_FALLBACK.heading);
    expect(screen.getByText(grants.heading)).toBeInTheDocument();
    expect(screen.getByText(grants.detail)).toBeInTheDocument();
  });

  it('falls back to the generic copy for a window with no purpose entry', () => {
    render(
      <PhilHostWorkspaceProvider modeKey="verification">
        <PhilEmptyState />
      </PhilHostWorkspaceProvider>,
    );
    expect(screen.getByText(PHIL_PURPOSE_FALLBACK.heading)).toBeInTheDocument();
  });

  it('tints the accent rule with the hosting window accent', () => {
    const { container } = render(
      <PhilHostWorkspaceProvider modeKey="programs">
        <PhilEmptyState />
      </PhilHostWorkspaceProvider>,
    );
    // Programs is emerald #059669 in DASHBOARD_TAB_ACCENTS.
    const rule = container.querySelector('span[aria-hidden="true"]') as HTMLSpanElement;
    expect(rule).not.toBeNull();
    expect(rule.style.background).toContain('rgb(5, 150, 105)');
  });

  it('an explicit accentHex still wins over the host window', () => {
    const { container } = render(
      <PhilHostWorkspaceProvider modeKey="programs">
        <PhilEmptyState accentHex="#22c55e" />
      </PhilHostWorkspaceProvider>,
    );
    const rule = container.querySelector('span[aria-hidden="true"]') as HTMLSpanElement;
    expect(rule.style.background).toContain('rgb(34, 197, 94)');
  });

  it('restates the Org Record when a first-turn payload is provided', () => {
    render(
      <PhilFirstTurnProvider
        value={{
          heading: 'All Peoples',
          lines: [
            'Identity: Name, EIN, and mission',
            'Programs: Listed publicly, not confirmed',
            'Money: Not connected',
            'Grants: None on file',
            'Knowledge: No files yet',
          ],
          ask: 'Confirm or correct the programs public filings listed.',
        }}
      >
        <PhilHostWorkspaceProvider modeKey="home">
          <PhilEmptyState />
        </PhilHostWorkspaceProvider>
      </PhilFirstTurnProvider>,
    );
    expect(screen.getByTestId('phil-first-turn')).toBeInTheDocument();
    expect(screen.getByText('All Peoples')).toBeInTheDocument();
    expect(screen.getByText('Programs: Listed publicly, not confirmed')).toBeInTheDocument();
    expect(
      screen.getByText('Confirm or correct the programs public filings listed.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(PHIL_PURPOSE_FALLBACK.heading)).toBeNull();
    expect(screen.queryByText(/you have no programs/i)).toBeNull();
    expect(screen.queryByText('$0')).toBeNull();
  });
});
