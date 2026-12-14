import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilStateProvider, usePhilMessages } from '../contexts/PhilStateContext';
import {
  PHIL_CONNECT_CONFIRMED_EVENT,
  PhilConnectorStreamArrivalMount,
} from './usePhilConnectorStreamArrival';

function MessagesProbe() {
  const messages = usePhilMessages();
  const visible = messages.filter((m) => m.type !== 'system-note');
  return (
    <div>
      <div data-testid="total-count">{messages.length}</div>
      <div data-testid="visible-count">{visible.length}</div>
      {visible.map((m, idx) => (
        <div key={idx} data-testid={`msg-${idx}`}>
          {m.content}
        </div>
      ))}
    </div>
  );
}

describe('PhilConnectorStreamArrivalMount', () => {
  it('appends a provider-attributed arrival message to Phil stream once and dedupes across mounts', () => {
    render(
      <PhilStateProvider>
        <PhilConnectorStreamArrivalMount />
        <PhilConnectorStreamArrivalMount />
        <MessagesProbe />
      </PhilStateProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
          detail: {
            provider: 'keela',
            providerName: 'Keela',
            status: 'synced',
            syncedCounts: { contacts: 318, donations: 410 },
            totalSynced: 728,
            syncRunId: 'run-keela-1',
            destination: {
              label: 'Donor Directory',
              linkText: 'Open Donor Directory',
              href: '/dashboard/donors/directory',
              modeKey: 'donors:directory',
            },
            message:
              'Keela connected. Synced 318 contacts and 410 donations. [Open Donor Directory](/dashboard/donors/directory)',
          },
        }),
      );
    });

    // Ensures hasMessages (messages.length > 1) flips true even from an empty initial store,
    // while only 1 visible assistant message is added despite two mounted listeners.
    expect(Number(screen.getByTestId('total-count').textContent)).toBeGreaterThan(1);
    expect(screen.getByTestId('visible-count').textContent).toBe('1');
    expect(screen.getByTestId('msg-0').textContent).toContain('Keela');
    expect(screen.getByTestId('msg-0').textContent).toContain('318 contacts');
    expect(screen.getByTestId('msg-0').textContent).toContain('410 donations');

    // Duplicate event for same run does not create a second bubble.
    act(() => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
          detail: {
            provider: 'keela',
            providerName: 'Keela',
            status: 'synced',
            syncedCounts: { contacts: 318, donations: 410 },
            totalSynced: 728,
            syncRunId: 'run-keela-1',
            message: 'Keela connected. Synced 318 contacts and 410 donations.',
          },
        }),
      );
    });
    expect(screen.getByTestId('visible-count').textContent).toBe('1');
  });

  it('upgrades a queued sync message in-place when background sync finishes and ignores bare porting ticks', () => {
    render(
      <PhilStateProvider>
        <PhilConnectorStreamArrivalMount />
        <MessagesProbe />
      </PhilStateProvider>,
    );

    // Bare internal porting-card event without status/message is ignored.
    act(() => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail: { provider: 'salesforce' } }),
      );
    });
    expect(screen.getByTestId('visible-count').textContent).toBe('0');

    // Queued event creates 1 arrival bubble.
    act(() => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
          detail: {
            provider: 'monday',
            providerName: 'Monday.com',
            status: 'queued',
            syncedCounts: {},
            totalSynced: 0,
            syncRunId: 'run-mon-1',
            message: 'Monday.com connected. Porting in background.',
          },
        }),
      );
    });
    expect(screen.getByTestId('visible-count').textContent).toBe('1');
    expect(screen.getByTestId('msg-0').textContent).toContain('Monday.com');

    // Completed poll upgrades that same bubble in-place with synced totals.
    act(() => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, {
          detail: {
            provider: 'monday',
            providerName: 'Monday.com',
            status: 'synced',
            syncedCounts: { items: 480 },
            totalSynced: 480,
            syncRunId: 'run-mon-1',
            message: 'Monday.com connected. Synced 480 items.',
          },
        }),
      );
    });
    expect(screen.getByTestId('visible-count').textContent).toBe('1');
    expect(screen.getByTestId('msg-0').textContent).toContain('480 items');
  });
});
