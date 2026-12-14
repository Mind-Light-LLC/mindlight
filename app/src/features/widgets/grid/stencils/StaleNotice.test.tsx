import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StaleNotice } from './StaleNotice';

describe('StaleNotice', () => {
  it('renders the updated timestamp and a labeled Refresh button when refresh is provided', () => {
    const refresh = vi.fn();
    const { container } = render(
      <StaleNotice stale={{ updated: '3 days ago', refresh }} title="Cash on hand" />,
    );

    const notice = screen.getByTestId('card-stale');
    expect(notice).toBeInTheDocument();
    expect(screen.getByText('Last updated 3 days ago.')).toBeInTheDocument();

    const icon = container.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');

    const button = screen.getByRole('button', { name: 'Refresh Cash on hand' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveTextContent('Refresh');

    fireEvent.click(button);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('omits the Refresh button when stale.refresh is undefined', () => {
    render(<StaleNotice stale={{ updated: 'yesterday' }} title="Waiting on you" />);

    expect(screen.getByTestId('card-stale')).toBeInTheDocument();
    expect(screen.getByText('Last updated yesterday.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('preserves punctuation and multi-word card titles in the button aria-label', () => {
    const refresh = vi.fn();
    render(
      <StaleNotice stale={{ updated: '2 hours ago', refresh }} title="Grants, awards & matching" />,
    );

    const button = screen.getByRole('button', { name: 'Refresh Grants, awards & matching' });
    fireEvent.click(button);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
