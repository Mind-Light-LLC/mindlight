import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  uploadPhilAttachment: vi.fn(),
  stagePhoto: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@api', () => ({
  storageApi: {
    uploadPhilAttachment: mocks.uploadPhilAttachment,
  },
  fieldProposalReviewApi: {
    stagePhoto: mocks.stagePhoto,
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-test-1' } }),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
  }),
}));

import { PhotoObservationCaptureSheet } from './PhotoObservationCaptureSheet';

describe('PhotoObservationCaptureSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uploads a photo, runs vision counting via stagePhoto, and renders itemized count receipt', async () => {
    mocks.uploadPhilAttachment.mockResolvedValue({
      ok: true,
      ref: {
        kind: 'image',
        mediaType: 'image/jpeg',
        storagePath: 'mind-light-test-nonprofit/user-test-1/crates.jpg',
        fileName: 'crates.jpg',
      },
    });
    mocks.stagePhoto.mockResolvedValue({
      data: {
        ok: true,
        proposalId: 'prop-123',
        extraction: {
          mode: 'individual_observation',
          observedWhat: 'produce crates and milk crates',
          totalCount: 20,
          unit: 'crates',
          countedItems: [
            { label: 'produce crates', count: 14, unit: 'crates' },
            { label: 'milk crates', count: 6, unit: 'crates' },
          ],
          extractedFields: { fluencyWpm: 98 },
          qualitativeObservation: 'Participant picked up 2 crates.',
          confidence: 0.92,
          summary: '20 crates counted.',
        },
      },
      error: null,
    });

    const onStaged = vi.fn();
    render(
      <PhotoObservationCaptureSheet
        open
        onClose={() => undefined}
        nonprofitId="mind-light-test-nonprofit"
        programs={[{ id: 'prog-1', name: 'Friday Pantry' }]}
        defaultProgramId="prog-1"
        personId="person-1"
        enrollmentId="enroll-1"
        personLabel="Maya R."
        onStaged={onStaged}
      />,
    );

    expect(screen.getByText('Capture photo observation for Maya R.')).toBeTruthy();

    const fileInput = screen.getByLabelText('Photo');
    const photo = new File(['img-bytes'], 'crates.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [photo] } });

    const captionInput = screen.getByLabelText('Context note (optional)');
    fireEvent.change(captionInput, { target: { value: 'Count crates for Maya' } });

    fireEvent.click(screen.getByRole('button', { name: /Count and stage for review/i }));

    await waitFor(() => {
      expect(screen.getByTestId('photo-staged-receipt')).toBeTruthy();
    });

    expect(mocks.stagePhoto).toHaveBeenCalledWith({
      nonprofitId: 'mind-light-test-nonprofit',
      storagePath: 'mind-light-test-nonprofit/user-test-1/crates.jpg',
      mediaType: 'image/jpeg',
      programId: 'prog-1',
      personId: 'person-1',
      enrollmentId: 'enroll-1',
      caption: 'Count crates for Maya',
      modeHint: 'individual_observation',
    });
    expect(screen.getByText(/14 crates · produce crates/i)).toBeTruthy();
    expect(screen.getByText(/fluencyWpm: 98/i)).toBeTruthy();
    expect(mocks.toastSuccess).toHaveBeenCalledTimes(1);
    expect(onStaged).toHaveBeenCalledTimes(1);
  });

  it('surfaces error alert and toast when stagePhoto fails', async () => {
    mocks.uploadPhilAttachment.mockResolvedValue({
      ok: true,
      ref: {
        kind: 'image',
        mediaType: 'image/png',
        storagePath: 'mind-light-test-nonprofit/user-test-1/blurry.png',
      },
    });
    mocks.stagePhoto.mockResolvedValue({
      data: null,
      error: { message: 'Could not extract a count from that photo.' },
    });

    render(
      <PhotoObservationCaptureSheet
        open
        onClose={() => undefined}
        nonprofitId="mind-light-test-nonprofit"
        programs={[{ id: 'prog-1', name: 'Friday Pantry' }]}
        defaultProgramId="prog-1"
      />,
    );

    const fileInput = screen.getByLabelText('Photo');
    fireEvent.change(fileInput, {
      target: { files: [new File(['x'], 'blurry.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: /Count and stage for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Could not extract a count from that photo.',
      );
    });
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
  });
});
