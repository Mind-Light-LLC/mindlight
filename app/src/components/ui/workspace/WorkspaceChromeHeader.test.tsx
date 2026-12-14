import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { shouldUnmaskReplayElement } from '@lib/monitoringActions';
import { WorkspaceChromeHeader } from './WorkspaceChromeHeader';

describe('WorkspaceChromeHeader', () => {
  it('renders the title inside a PostHog replay-safe header with neutral fallback border', () => {
    render(<WorkspaceChromeHeader title="Grants" />);

    const header = screen.getByTestId('workspace-chrome-header');
    const heading = screen.getByRole('heading', { level: 2, name: 'Grants' });

    expect(header).toHaveAttribute('data-ph-safe', '');
    expect(shouldUnmaskReplayElement(heading)).toBe(true);
    expect(header.style.borderLeft).toContain('var(--ml-color-border-strong');
    expect(header.querySelector('p')).toBeNull();
    expect(header.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('renders optional subtitle and animated accent rule when provided', () => {
    render(
      <WorkspaceChromeHeader
        title="Finances"
        subtitle="Cash accounts, restricted funds, and grant spend."
        accent="rgb(22, 101, 52)"
      />,
    );

    const header = screen.getByTestId('workspace-chrome-header');
    const subtitle = screen.getByText('Cash accounts, restricted funds, and grant spend.');
    const accentBar = header.querySelector<HTMLElement>('[aria-hidden="true"]');

    expect(shouldUnmaskReplayElement(subtitle)).toBe(true);
    expect(header.style.borderLeft).toBe('3px solid rgb(22, 101, 52)');
    expect(accentBar).not.toBeNull();
    expect(accentBar?.style.background).toBe('rgb(22, 101, 52)');
  });

  it('renders interactive right-side actions while keeping embedded inputs masked for replay', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <WorkspaceChromeHeader
        title="Donors"
        actions={
          <>
            <input aria-label="Filter donors" defaultValue="Ada Lovelace" />
            <button type="button" onClick={onSave}>
              All changes saved
            </button>
          </>
        }
      />,
    );

    const filterInput = screen.getByLabelText('Filter donors');
    const actionButton = screen.getByRole('button', { name: 'All changes saved' });

    expect(shouldUnmaskReplayElement(actionButton)).toBe(true);
    expect(shouldUnmaskReplayElement(filterInput)).toBe(false);

    await user.click(actionButton);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
