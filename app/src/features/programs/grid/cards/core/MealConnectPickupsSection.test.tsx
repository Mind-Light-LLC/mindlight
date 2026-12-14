import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MealConnectPickupRow, ProgramSurfaceRecord } from '@api';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '@features/phil';
import { MealConnectPickupsSection } from './MealConnectPickupsSection';

const PICKUPS: MealConnectPickupRow[] = [
  {
    id: 'mc-1',
    externalId: 'MC-1001',
    asOfDate: '2026-12-08',
    category: 'Dairy',
    donorSite: 'Whole Foods Berkeley',
    quantityLb: 310,
    unitOfMeasure: 'lb',
    totalValue: 620,
    sourceSystem: 'mealconnect',
    updatedAt: '2026-12-08T12:00:00Z',
  },
  {
    id: 'mc-2',
    externalId: 'MC-1002',
    asOfDate: '2026-12-07',
    category: 'Produce',
    donorSite: 'Trader Joes Pasadena',
    quantityLb: 480,
    unitOfMeasure: 'lb',
    totalValue: 912,
    sourceSystem: 'mealconnect',
    updatedAt: '2026-12-07T12:00:00Z',
  },
];

const PROCESSED_RECORD: ProgramSurfaceRecord = {
  id: 'rec-stop-2',
  nonprofit_id: 'np-1',
  program_id: 'prog-rec',
  module_id: 'mealconnect_stops',
  module_type: 'field_sites',
  sort_order: 0,
  created_by: 'u1',
  created_at: '2026-12-07T14:00:00Z',
  updated_at: '2026-12-07T14:00:00Z',
  data: {
    kind: 'recovery_stop',
    site_name: 'Trader Joes Pasadena',
    mealconnect_inventory_id: 'mc-2',
    produce_lb: 480,
  },
};

describe('MealConnectPickupsSection', () => {
  it('dispatches PHIL_LAUNCH_INTEGRATION_EVENT for mealconnect from empty state', () => {
    const launched: Array<Record<string, unknown>> = [];
    const onLaunch = (e: Event) => {
      launched.push((e as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    try {
      render(
        <MealConnectPickupsSection
          pickups={[]}
          programRecords={[]}
          donorSitesCount={0}
          loading={false}
          error={null}
          processingPickupId={null}
          onProcessPickup={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByTestId('connect-mealconnect-cta'));
      expect(launched).toHaveLength(1);
      expect(launched[0].provider).toBe('mealconnect');
    } finally {
      window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    }
  });

  it('renders loading and error states explicitly', () => {
    const { rerender } = render(
      <MealConnectPickupsSection
        pickups={[]}
        programRecords={[]}
        donorSitesCount={0}
        loading={true}
        error={null}
        processingPickupId={null}
        onProcessPickup={vi.fn()}
      />,
    );
    expect(screen.getByText(/Loading synced MealConnect pickups/i)).toBeInTheDocument();

    rerender(
      <MealConnectPickupsSection
        pickups={[]}
        programRecords={[]}
        donorSitesCount={0}
        loading={false}
        error="Could not load MealConnect inventory"
        processingPickupId={null}
        onProcessPickup={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load MealConnect inventory');
  });

  it('shows Processed pill for processed pickups and submits edited weight + SB 1383 category for incoming pickups', () => {
    const onProcessPickup = vi.fn();
    render(
      <MealConnectPickupsSection
        pickups={PICKUPS}
        programRecords={[PROCESSED_RECORD]}
        donorSitesCount={2}
        loading={false}
        error={null}
        processingPickupId={null}
        onProcessPickup={onProcessPickup}
      />,
    );

    expect(screen.getByText('1 incoming to process')).toBeInTheDocument();
    expect(screen.getByText('1 processed')).toBeInTheDocument();
    expect(screen.getByText('790 total lb rescued')).toBeInTheDocument();
    expect(screen.getByTestId('mealconnect-processed-pill-mc-2')).toHaveTextContent('Processed');

    const weightInput = screen.getByLabelText('Received weight for Whole Foods Berkeley');
    fireEvent.change(weightInput, { target: { value: '305' } });

    const categoryCombo = screen.getByRole('combobox', {
      name: 'SB 1383 category for Whole Foods Berkeley',
    });
    fireEvent.click(categoryCombo);
    fireEvent.click(screen.getByRole('option', { name: 'Prepared' }));

    fireEvent.click(screen.getByTestId('process-pickup-mc-1'));

    expect(onProcessPickup).toHaveBeenCalledWith({
      pickup: PICKUPS[0],
      receivedLb: 305,
      sb1383Category: 'prepared_lb',
    });
  });
});
