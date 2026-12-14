import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WorkspaceOpeningScreen from './WorkspaceOpeningScreen';

describe('WorkspaceOpeningScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders workspace title, role subtitle, and progresses through opening stages', () => {
    render(<WorkspaceOpeningScreen workspaceName="Narika" roleLabel="Nonprofit" />);

    expect(screen.getByTestId('workspace-opening-screen')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Opening Narika' })).toBeInTheDocument();
    expect(screen.getByText('Entering as Nonprofit')).toBeInTheDocument();
    expect(screen.getByText('Verifying your organization and role')).toBeInTheDocument();
    expect(screen.getByText('Preparing your governed record')).toBeInTheDocument();
    expect(screen.getByText('Connecting Phil to your workspace')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(500);
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByRole('heading', { name: 'Opening Narika' })).toBeInTheDocument();
  });

  it('falls back to a generic workspace heading and omits subtitle when optional values are empty', () => {
    const { unmount } = render(<WorkspaceOpeningScreen workspaceName="" roleLabel={null} />);

    expect(screen.getByRole('heading', { name: 'Opening your workspace' })).toBeInTheDocument();
    expect(screen.queryByText(/Entering as/i)).toBeNull();
    unmount();
  });
});
