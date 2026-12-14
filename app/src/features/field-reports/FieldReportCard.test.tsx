import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const acceptMock = vi.fn();
const toastSuccess = vi.fn();

vi.mock('@api', () => ({
  fieldProposalReviewApi: {
    listPending: vi.fn(),
    accept: (...args: unknown[]) => acceptMock(...args),
    reject: vi.fn(),
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: toastSuccess,
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

import FieldReportCard from './FieldReportCard';

describe('FieldReportCard multimodal vision modes', () => {
  beforeEach(() => {
    acceptMock.mockReset();
    toastSuccess.mockReset();
  });

  it('renders itemized vision counts, confidential participant badge, and submits qualitative draft case note', async () => {
    acceptMock.mockResolvedValue({
      data: { ok: true, resultKind: 'service_event', caseNoteId: 'note-1' },
      error: null,
    });
    const onDecided = vi.fn();

    render(
      <FieldReportCard
        nonprofitId="mind-light-test-nonprofit"
        onDecided={onDecided}
        proposal={{
          id: 'prop-indiv-1',
          nonprofit_id: 'mind-light-test-nonprofit',
          program_id: 'prog-1',
          channel_id: null,
          message_id: null,
          kind: 'outcome_report',
          confidence: 'low',
          status: 'pending',
          created_at: '2026-12-06T17:00:00.000Z',
          proposed: {
            summary: '3 chapter books and 104 WPM fluency check.',
            suggestedValue: 3,
            suggestedUnit: 'books',
            metricName: null,
            occurredAt: '2026-12-06T17:00:00.000Z',
            observationMode: 'individual_observation',
            observedWhat: 'chapter books',
            countedItems: [{ label: 'chapter books', count: 3, unit: 'books' }],
            extractedFields: { fluencyWpm: 104 },
            personId: 'person-1',
            enrollmentId: 'enroll-1',
            personDisplayName: 'Maya R.',
            personRestricted: true,
            qualitativeObservation: 'Read 104 WPM smoothly.',
          },
          evidence: {
            body: 'Reading check',
            mediaUrl: 'https://signed.example/photo.jpg',
            phone: null,
            workerName: 'Caseworker Sam',
            channel: 'case_sheet_camera',
            derivation: 'Vision count (google/gemma-4-31B-it, 94% model confidence).',
          },
        }}
      />,
    );

    expect(screen.getByTestId('proposal-mode-badge').textContent).toContain('Maya R.');
    expect(screen.getByTestId('proposal-mode-badge').textContent).toContain('(Confidential)');
    expect(screen.getByTestId('proposal-counted-chip').textContent).toContain('3 books');
    expect(screen.getByTestId('proposal-extracted-field').textContent).toContain('fluencyWpm: 104');

    const metricInput = screen.getByLabelText(/Service or observation metric/i);
    fireEvent.change(metricInput, { target: { value: 'Books borrowed' } });

    const noteTextarea = screen.getByLabelText(/Draft case note/i);
    fireEvent.change(noteTextarea, { target: { value: 'Read 104 WPM and borrowed 3 books.' } });

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => {
      expect(acceptMock).toHaveBeenCalledWith({
        nonprofitId: 'mind-light-test-nonprofit',
        proposalId: 'prop-indiv-1',
        metricName: 'Books borrowed',
        metricAchieved: 3,
        metricUnit: 'books',
        qualitativeNote: 'Read 104 WPM and borrowed 3 books.',
      });
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      'Recorded "Books borrowed" on the participant record and saved a draft case note.',
    );
    expect(onDecided).toHaveBeenCalledTimes(1);
  });
});
