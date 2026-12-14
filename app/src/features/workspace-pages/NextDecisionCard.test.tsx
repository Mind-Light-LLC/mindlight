import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NextDecisionCard } from './NextDecisionCard';

describe('NextDecisionCard', () => {
  it('shows load failure and offers a retry without claiming the queue is empty', () => {
    const retry = vi.fn();
    render(<NextDecisionCard accent="#4d7254" state={{ status: 'error', retry }} />);
    expect(screen.getByText('Could not load the next decision')).toBeTruthy();
    expect(screen.queryByText('No decision queued')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('marks an old decision stale while preserving its action', () => {
    const refresh = vi.fn();
    const onOpen = vi.fn();
    render(
      <NextDecisionCard
        accent="#4d7254"
        state={{
          status: 'stale',
          decision: {
            title: 'Review award report',
            detail: 'The due date needs a human review.',
            actionLabel: 'Open report',
            onOpen,
          },
          refresh,
        }}
      />,
    );
    expect(screen.getByText('May be out of date')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open report/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });
});
