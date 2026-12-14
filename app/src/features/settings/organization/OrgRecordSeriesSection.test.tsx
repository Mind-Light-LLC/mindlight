import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrgRecordSeriesSection } from './OrgRecordSeriesSection';
import type { UseOrgRecordAssertionsResult } from './useOrgRecordAssertions';

const mk = (seriesEntries: UseOrgRecordAssertionsResult['seriesEntries']) => ({
  seriesEntries,
  savingKey: null,
  saveFactsBatch: vi.fn(),
});

describe('OrgRecordSeriesSection', () => {
  afterEach(cleanup);
  it('renders empty state, FY row, and validates fiscal year', () => {
    render(<OrgRecordSeriesSection editable assertions={mk([])} />);
    expect(screen.getByText('No annual snapshots recorded yet')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Fiscal year (P585)'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add fiscal year snapshot' }));
    expect(screen.getByRole('alert').textContent).toContain('4-digit fiscal year');
    cleanup();
    render(
      <OrgRecordSeriesSection
        editable={false}
        assertions={mk([
          {
            key: '2023:form_990',
            fiscalYear: 2023,
            basis: 'form_990',
            totalRevenue: {
              value: 250000,
              rowId: 'r1',
              sourceSystem: 'irs_990',
              providedOrInferred: 'inferred',
            },
            provenanceSources: [{ sourceSystem: 'irs_990', providedOrInferred: 'inferred' }],
          },
        ])}
      />,
    );
    expect(screen.getByText('FY2023')).toBeTruthy();
    expect(screen.getByText('$250,000')).toBeTruthy();
  });
});
