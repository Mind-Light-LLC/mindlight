import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProgramsPageData } from '../../data/programsPageData';
import {
  DistributionLowerGrid,
  EducationRoomSections,
  MobilePantryRoomSections,
  PersonPillsRow,
  RecoveryRoomSections,
  SharedPantrySection,
} from './ProgramOperatingRoomSections';

describe('ProgramOperatingRoomSections', () => {
  it('renders pantry empty/error states, person pills, and distribution, recovery, mobile, and education sections', () => {
    const noop = vi.fn();
    render(
      <div>
        <PersonPillsRow people={[]} />
        <PersonPillsRow
          people={[{ id: '1', initials: 'JM', name: 'Janelle Morimoto', role: 'Staff' }]}
        />
        <SharedPantrySection
          records={[]}
          loading={false}
          error="Failed to load pantry"
          resolveSender={() => null}
          onAdjust={noop}
          onRemove={noop}
          onConfirmCount={noop}
        />
        <DistributionLowerGrid
          enrolledCount={42}
          people={[]}
          lowStock={[{ name: 'Milk', quantity: 2, unit: 'gallons' }]}
        />
        <RecoveryRoomSections
          stops={[]}
          scale={{
            totalLb: 100,
            produceLb: 100,
            dairyLb: 0,
            proteinLb: 0,
            grainsLb: 0,
            preparedLb: 0,
            nonFoodLb: 0,
            otherLb: 0,
            recordedAt: null,
          }}
          wasteRecords={[]}
          resolveSender={() => null}
          onAdjust={noop}
          onRemove={noop}
        />
        <MobilePantryRoomSections
          runRecords={[]}
          pantryRecords={[]}
          people={[]}
          resolveSender={() => null}
          onAdjust={noop}
          onRemove={noop}
          onConfirmCount={noop}
        />
        <EducationRoomSections
          sessionRecords={[]}
          data={{ fieldReports: { count: 1 } } as unknown as ProgramsPageData}
        />
      </div>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load pantry');
    expect(screen.getByText('Janelle Morimoto')).toBeInTheDocument();
    expect(screen.getByText('Milk')).toBeInTheDocument();
    expect(screen.getByText('100 lb total')).toBeInTheDocument();
    expect(screen.getByText(/Not pantry food/i)).toBeInTheDocument();
  });
});
