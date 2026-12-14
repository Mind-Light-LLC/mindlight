import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DeadlineTimeline from './DeadlineTimeline';

describe('DeadlineTimeline preview', () => {
  it('labels the fixed example date and bounds the month controls', () => {
    render(<DeadlineTimeline />);
    expect(screen.getByText(/Example timeline as of September 24, 2026/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'County Aging Services renewal, Submit, Nov 1' }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Earlier months' }));
    expect(screen.getByRole('button', { name: 'Earlier months' })).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Deadlines, July to September' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset example window' }));
    fireEvent.click(screen.getByRole('button', { name: 'Later months' }));
    expect(screen.getByRole('button', { name: 'Later months' })).toBeDisabled();
    expect(
      screen.getByRole('group', { name: 'Deadlines, September to November' }),
    ).toBeInTheDocument();
  });
  it('moves focus through deadlines in date order and opens a static example next step', () => {
    render(<DeadlineTimeline />);
    const first = screen.getByRole('button', {
      name: 'Hometown Bank community fund, Submit, Aug 14',
    });
    const next = screen.getByRole('button', {
      name: 'Packard Foundation proposal, Internal review, Oct 2',
    });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(next).toHaveFocus();
    fireEvent.click(next);
    expect(screen.getByTestId('timeline-detail')).toHaveTextContent(
      'Next example step: Finish the last 5 answers',
    );
    fireEvent.click(next);
    expect(screen.queryByTestId('timeline-detail')).toBeNull();
    fireEvent.keyDown(next, { key: 'ArrowLeft' });
    expect(first).toHaveFocus();
  });
});
