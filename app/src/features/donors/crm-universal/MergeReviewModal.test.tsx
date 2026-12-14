// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DuplicateMergeCandidate } from './DonorDuplicateMergeQueue';
import { MergeReviewModal } from './MergeReviewModal';

afterEach(cleanup);

const SAMPLE_CANDIDATE: DuplicateMergeCandidate = {
  id: 'pair-1',
  entityKind: 'contact',
  confidenceScore: 0.91,
  matchReasons: ['Same email'],
  survivor: {
    id: 'c-1',
    displayName: 'Maya Lin',
    email: 'maya@example.org',
    phone: null,
    cityState: 'Oakland, CA',
    recordSource: 'crm_contacts',
  },
  duplicate: {
    id: 'c-2',
    displayName: 'M. Lin',
    email: 'maya@example.org',
    phone: '510-555-0199',
    cityState: null,
    recordSource: 'crm_contacts',
  },
};

describe('MergeReviewModal', () => {
  it('renders comparison fields with honest Not recorded nulls and handles reason/confirm actions', () => {
    const onChangeReason = vi.fn();
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <MergeReviewModal
        candidate={SAMPLE_CANDIDATE}
        mergeReason="Same email"
        submitting={false}
        onChangeReason={onChangeReason}
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Maya Lin')).toBeTruthy();
    expect(screen.getByText('M. Lin')).toBeTruthy();
    expect(screen.getAllByText('Not recorded').length).toBe(2);

    fireEvent.change(screen.getByLabelText(/Audit reason/), {
      target: { value: 'Confirmed by phone' },
    });
    expect(onChangeReason).toHaveBeenCalledWith('Confirmed by phone');

    fireEvent.click(screen.getByTestId('confirm-merge-button'));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
