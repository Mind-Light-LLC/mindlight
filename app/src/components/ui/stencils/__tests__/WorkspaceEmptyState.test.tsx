import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceEmptyState } from '../WorkspaceEmptyState';

describe('WorkspaceEmptyState', () => {
  it('renders distinct empty, loading, error, and not-connected states (DR-006)', () => {
    const onRetry = vi.fn();
    const onCreate = vi.fn();

    const { rerender } = render(
      <WorkspaceEmptyState
        title="No events scheduled yet"
        description="Create your next benefit dinner, community day, or fundraiser."
        primaryAction={{ label: 'Create event', onClick: onCreate }}
      />,
    );

    expect(screen.getByText('No events scheduled yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    expect(onCreate).toHaveBeenCalledTimes(1);

    rerender(<WorkspaceEmptyState title="Events" state="loading" />);
    expect(screen.getByLabelText('Loading Events')).toBeInTheDocument();

    rerender(
      <WorkspaceEmptyState
        title="Events could not load"
        state="error"
        errorMessage="Network timeout reading events."
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Network timeout reading events.');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <WorkspaceEmptyState title="Donations" state="not-connected" unconnectedSource="Stripe" />,
    );
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect Stripe' })).toBeInTheDocument();
  });

  it('draws a compact card size with a heading, one sentence, and one action', () => {
    const open = vi.fn();
    render(
      <WorkspaceEmptyState
        size="card"
        title="Nothing due this week"
        description="Grant deadlines, unpaid bills, and tasks given to you show up here."
        primaryAction={{ label: 'Open Grants', onClick: open }}
      />,
    );
    expect(screen.getByText('Nothing due this week')).toBeInTheDocument();
    expect(document.querySelector('[data-empty-size="card"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Grants' }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
