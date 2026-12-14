/**
 * The pending card replaced a floating progress strip. What matters is that it
 * behaves like a row in the portfolio: it names the thing honestly, it advances,
 * and it never claims to be openable before there is anything to open.
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PendingApplicationCard from './PendingApplicationCard';

describe('PendingApplicationCard', () => {
  it('names the card by the file, because no grant title exists yet', () => {
    // Inventing a title and swapping it when the parse lands would be worse
    // than showing the thing the person actually chose.
    render(<PendingApplicationCard fileName="cascade-health-nofo.pdf" status="parsing" />);
    expect(screen.getByText('cascade-health-nofo.pdf')).toBeInTheDocument();
  });

  it('advances the rule as the run moves through its phases', () => {
    const { rerender } = render(<PendingApplicationCard fileName="a.pdf" status="uploading" />);
    expect(screen.getByTestId('pending-application-progress')).toHaveStyle({
      width: `${(1 / 3) * 100}%`,
    });

    rerender(<PendingApplicationCard fileName="a.pdf" status="writing" />);
    expect(screen.getByTestId('pending-application-progress')).toHaveStyle({ width: '100%' });
  });

  it('is not a button, because there is no application id to open yet', () => {
    render(<PendingApplicationCard fileName="a.pdf" status="parsing" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('announces progress to assistive tech without stealing focus', () => {
    render(<PendingApplicationCard fileName="a.pdf" status="parsing" />);
    const card = screen.getByTestId('pending-application-card');
    expect(card).toHaveAttribute('aria-live', 'polite');
    expect(card).toHaveAttribute('aria-label', expect.stringContaining('a.pdf'));
  });
});
