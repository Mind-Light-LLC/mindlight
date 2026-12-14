import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, act } from '@testing-library/react';
import { clearCsvPortProgress, publishCsvPortProgress } from '../csvPortProgressStore';
import { PortingCapsuleBanner } from './PortingCapsuleBanner';
import type { PhilConnectConfirmation } from './useConnectLauncher';

const mkConfirmation = (
  overrides: Partial<PhilConnectConfirmation> = {},
): PhilConnectConfirmation => ({
  provider: 'monday',
  providerName: 'Monday.com',
  status: 'queued',
  syncedCounts: { items: 120 },
  totalSynced: 120,
  sourceTotals: { items: 480 },
  totalSource: 480,
  sliceIndex: 2,
  estimatedSlices: 4,
  quarantinedCount: 0,
  syncRunId: 'run_1',
  destination: {
    label: 'Donor Directory',
    linkText: 'Open Donor Directory',
    href: '/dashboard/donors/directory',
    modeKey: 'donors:directory',
  },
  message:
    'Monday.com connected. Porting in background (120 / 480 records, 25%). [Open Donor Directory](/dashboard/donors/directory)',
  ...overrides,
});

describe('PortingCapsuleBanner', () => {
  it('renders live fraction readout while queued and reconciled receipt with quarantined note when synced', () => {
    const onNavigate = vi.fn();
    const onDismiss = vi.fn();

    const { rerender } = render(
      <PortingCapsuleBanner
        confirmation={mkConfirmation()}
        onNavigateDestination={onNavigate}
        onDismiss={onDismiss}
      />,
    );

    const capsule = screen.getByTestId('phil-connect-confirmation');
    expect(capsule).toHaveAttribute('role', 'status');
    expect(capsule).toHaveAttribute('aria-live', 'polite');
    expect(capsule).toHaveTextContent('Porting Monday.com · 120 / 480 (25%)');
    expect(screen.queryByTestId('porting-capsule-orb')).not.toBeInTheDocument();

    rerender(
      <PortingCapsuleBanner
        confirmation={mkConfirmation({ totalSource: 0, sourceTotals: {}, totalSynced: 45 })}
        onNavigateDestination={onNavigate}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('phil-connect-confirmation')).toHaveTextContent(
      'Porting Monday.com · 45 synced',
    );

    rerender(
      <PortingCapsuleBanner
        confirmation={mkConfirmation({
          status: 'synced',
          totalSynced: 480,
          quarantinedCount: 2,
          message:
            'Monday.com connected. Synced 480 items. [Open Donor Directory](/dashboard/donors/directory)',
        })}
        onNavigateDestination={onNavigate}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByTestId('phil-connect-confirmation')).toHaveTextContent(
      'Monday.com connected. Synced 480 items. · 2 flagged for review',
    );

    fireEvent.click(screen.getByRole('link', { name: 'Open Donor Directory' }));
    expect(onNavigate).toHaveBeenCalledWith('donors:directory');
    expect(onDismiss).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Dismiss connection confirmation'));
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('reads live chunked CSV batch progress directly from chunkedCsvPort progress store', () => {
    clearCsvPortProgress();
    render(
      <PortingCapsuleBanner
        confirmation={mkConfirmation({ provider: 'apricot', providerName: 'Apricot' })}
        onNavigateDestination={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    act(() => {
      publishCsvPortProgress({
        provider: 'apricot',
        providerName: 'Apricot',
        status: 'running',
        rowsProcessed: 40000,
        totalRows: 200000,
        sliceIndex: 20,
        totalSlices: 100,
        quarantinedCount: 1,
      });
    });
    expect(screen.getByTestId('phil-connect-confirmation')).toHaveTextContent(
      'Porting Apricot · 40000 / 200000 (20%) · Slice 20/100',
    );

    act(() => {
      publishCsvPortProgress({
        provider: 'apricot',
        providerName: 'Apricot',
        status: 'completed',
        rowsProcessed: 200000,
        totalRows: 200000,
        sliceIndex: 100,
        totalSlices: 100,
        quarantinedCount: 3,
      });
    });
    expect(screen.getByTestId('phil-connect-confirmation')).toHaveTextContent(
      'Apricot connected. Synced 200000 records. · 3 flagged for review',
    );

    act(() => {
      publishCsvPortProgress({
        provider: 'apricot',
        providerName: 'Apricot',
        status: 'validated_preview_only',
        persisted: false,
        persistedRowCount: 0,
        rowsProcessed: 25,
        totalRows: 25,
        sliceIndex: 1,
        totalSlices: 1,
        quarantinedCount: 0,
      });
    });
    expect(screen.getByTestId('phil-connect-confirmation')).toHaveTextContent(
      'Apricot export validated against the canonical schema (preview only, no rows written yet).',
    );
    expect(screen.getByTestId('phil-connect-confirmation').textContent).not.toMatch(
      /Committed to canonical record|Synced 25 records/i,
    );
    clearCsvPortProgress();
  });
});
