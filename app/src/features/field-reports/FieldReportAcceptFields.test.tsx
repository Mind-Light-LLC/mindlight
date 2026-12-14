import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FieldProposal } from '@api';
import { FieldReportAcceptFields } from './FieldReportAcceptFields';

function makeProposal(overrides: Partial<FieldProposal['proposed']> = {}): FieldProposal {
  return {
    id: 'prop-1',
    nonprofit_id: 'org-1',
    program_id: 'prog-1',
    status: 'pending',
    created_at: '2026-12-07T15:00:00Z',
    proposed: {
      summary: 'Received 24 produce crates',
      ...overrides,
    },
  } as unknown as FieldProposal;
}

describe('FieldReportAcceptFields', () => {
  it('returns null when proposal has no structured photo observation fields', () => {
    const { container } = render(
      <FieldReportAcceptFields
        proposal={makeProposal({ observationMode: 'outcome_text' })}
        direction="inbound"
        setDirection={vi.fn()}
        qualitativeNote=""
        setQualitativeNote={vi.fn()}
        disabled={false}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders inventory count badges, extracted fields, and direction selector', () => {
    const setDirection = vi.fn();
    render(
      <FieldReportAcceptFields
        proposal={makeProposal({
          observationMode: 'inventory_count',
          countedItems: [{ label: 'Produce crates', count: 24, unit: 'crates', confidence: 0.94 }],
          extractedFields: { carrier: 'Bay Harvest' },
        })}
        direction="inbound"
        setDirection={setDirection}
        qualitativeNote=""
        setQualitativeNote={vi.fn()}
        disabled={false}
      />,
    );

    expect(screen.getByTestId('proposal-mode-badge').textContent).toContain(
      'Shipment / inventory count',
    );
    expect(screen.getByTestId('proposal-counted-chip').textContent).toContain(
      '24 crates · Produce crates',
    );
    expect(screen.getByTestId('proposal-extracted-field').textContent).toContain(
      'carrier: Bay Harvest',
    );
  });

  it('renders individual observation confidential badge and editable draft case note', () => {
    const setQualitativeNote = vi.fn();
    render(
      <FieldReportAcceptFields
        proposal={makeProposal({
          observationMode: 'individual_observation',
          personDisplayName: 'Maria Lopez',
          personRestricted: true,
        })}
        direction="inbound"
        setDirection={vi.fn()}
        qualitativeNote="Initial note"
        setQualitativeNote={setQualitativeNote}
        disabled={false}
      />,
    );

    expect(screen.getByTestId('proposal-mode-badge').textContent).toContain(
      'Maria Lopez (Confidential)',
    );
    const textarea = screen.getByLabelText(/Draft case note/i);
    fireEvent.change(textarea, { target: { value: 'Picked up 2 produce boxes' } });
    expect(setQualitativeNote).toHaveBeenCalledWith('Picked up 2 produce boxes');
  });
});
