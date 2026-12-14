import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  NoSearchMatchState,
  NothingSelectedState,
  SharedEmptyState,
  SharedErrorState,
  SharedLoadingState,
  SharedRestrictedState,
} from './StorePaneStates';

describe('StorePaneStates', () => {
  it('renders loading, error with retry, empty, restricted, no-match, and nothing-selected states', () => {
    const onRetry = vi.fn();
    const onClear = vi.fn();

    render(
      <>
        <SharedLoadingState />
        <SharedErrorState onRetry={onRetry} />
        <SharedEmptyState />
        <SharedRestrictedState />
        <NoSearchMatchState query="abc" onClear={onClear} />
        <NothingSelectedState />
      </>,
    );

    expect(screen.getByRole('status', { name: 'Loading workspaces' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Shared workspaces could not load. Nothing was changed.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    expect(
      screen.getByText('Nothing shared yet. Workspaces other nonprofits share will show up here.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Shared workspaces are off for staff.')).toBeInTheDocument();
    expect(screen.getByText('No workspaces match "abc".')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Pick a workspace to see what you get.')).toBeInTheDocument();
  });
});
