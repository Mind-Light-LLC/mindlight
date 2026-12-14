import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { SurfaceState, formatAsOf } from './SurfaceState';

const navigation = vi.hoisted(() => ({ dispatchDashboardSettingsNavigation: vi.fn() }));
vi.mock('@lib/dashboardNavigation', () => navigation);

describe('SurfaceState: loading', () => {
  it('renders a busy status region of bones, never a spinner and never an empty state', () => {
    render(<SurfaceState state="loading" lines={4} label="Loading donors" />);
    const status = screen.getByRole('status', { name: 'Loading donors' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status.querySelectorAll('[aria-hidden]')).toHaveLength(4);
    expect(screen.queryByText(/nothing|no /i)).not.toBeInTheDocument();
  });

  it('draws a workspace body: heading, KPI strip and rows, in one status region', () => {
    render(<SurfaceState state="loading" shape="body" lines={2} data-testid="body" />);
    const body = screen.getByTestId('body');
    expect(body).toHaveAttribute('data-surface-state', 'loading');
    // Two heading bones, three KPI bones, and two rows (each a status region of its own).
    expect(screen.getAllByRole('status').length).toBeGreaterThanOrEqual(3);
    expect(body.querySelectorAll('[aria-hidden]').length).toBeGreaterThanOrEqual(5);
  });
});

describe('SurfaceState: empty', () => {
  it('delegates to EmptyState with title, description and a working action', () => {
    const onClick = vi.fn();
    render(
      <SurfaceState
        state="empty"
        title="No donations yet"
        description="Record the first one and it lands here."
        action={{ label: 'Record a gift', onClick }}
      />,
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('No donations yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Record a gift' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('SurfaceState: not-connected', () => {
  it('names the source, never claims the org has nothing, and opens the integrations door', () => {
    navigation.dispatchDashboardSettingsNavigation.mockClear();
    render(<SurfaceState state="not-connected" source="your bank" />);
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText(/wired to your bank/)).toBeInTheDocument();
    expect(screen.queryByText(/^No /)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Connect your bank' }));
    expect(navigation.dispatchDashboardSettingsNavigation).toHaveBeenCalledWith(
      'integrations',
      'Connect your bank',
    );
  });

  it('renders no door when the gap is not the reader’s to close', () => {
    render(<SurfaceState state="not-connected" source="donations" connect={null} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('accepts a caller-supplied door', () => {
    const onClick = vi.fn();
    render(
      <SurfaceState
        state="not-connected"
        source="QuickBooks"
        connect={{ label: 'Link QuickBooks', onClick }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Link QuickBooks' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('SurfaceState: error', () => {
  it('is an alert with the message and a retry', () => {
    const retry = vi.fn();
    render(<SurfaceState state="error" message="The donations query threw." retry={retry} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('This could not be loaded');
    expect(alert).toHaveTextContent('The donations query threw.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('omits the retry when the caller cannot offer one', () => {
    render(<SurfaceState state="error" title="Books unavailable" message="Try later." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Books unavailable');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('SurfaceState: stale', () => {
  it('renders the children under an as-of marker with a refresh', () => {
    const refresh = vi.fn();
    const asOf = new Date('2026-08-30T15:42:00');
    render(
      <SurfaceState state="stale" asOf={asOf} refresh={refresh}>
        <p>$12,400 raised</p>
      </SurfaceState>,
    );
    expect(screen.getByText('$12,400 raised')).toBeInTheDocument();
    const time = screen.getByText(formatAsOf(asOf));
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', asOf.toISOString());
    expect(screen.getByText(/As of/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('formats today as a time and any other day with its date', () => {
    const now = new Date('2026-09-01T10:00:00');
    expect(formatAsOf(new Date('2026-09-01T15:42:00'), now)).toBe('3:42 PM');
    expect(formatAsOf(new Date('2026-08-30T15:42:00'), now)).toBe('Aug 30, 3:42 PM');
    expect(formatAsOf('not a date', now)).toBe('an unknown time');
  });
});

describe('SurfaceState: empty and not-connected are different sentences', () => {
  // The whole point of the primitive. Given the same source, the empty state
  // says the organisation has nothing; the not-connected state says nobody
  // looked. A director must be able to tell those apart at a glance.
  it('renders different copy for the same source', () => {
    const { unmount } = render(<SurfaceState state="empty" title="No donations yet" />);
    const emptyCopy = document.body.textContent;
    unmount();
    render(<SurfaceState state="not-connected" source="donations" connect={null} />);
    const notConnectedCopy = document.body.textContent;

    expect(emptyCopy).toContain('No donations yet');
    expect(emptyCopy).not.toContain('Not connected');
    expect(notConnectedCopy).toContain('Not connected');
    expect(notConnectedCopy).toContain('donations');
    expect(notConnectedCopy).not.toMatch(/No donations/);
    expect(notConnectedCopy).not.toMatch(/nothing yet/i);
    expect(emptyCopy).not.toBe(notConnectedCopy);
  });
});
