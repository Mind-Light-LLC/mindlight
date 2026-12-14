import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { MissionLedgerReviewFlow } from './MissionLedgerReviewFlow';
import {
  emptyMissionLedgerFixture,
  reviewFlowMixedSourcesFixture,
} from './fixtures/missionLedgerFixture';

describe('MissionLedgerReviewFlow', () => {
  it('renders the bootstrapping loading state for an empty draft', () => {
    render(<MissionLedgerReviewFlow snapshot={emptyMissionLedgerFixture} viewerRole="admin" />);
    expect(screen.getByTestId('mission-ledger-review-bootstrapping')).toBeDefined();
    expect(screen.getByText(/Phil is preparing your mission/i)).toBeDefined();
    // None of the review sections render in the loading state.
    expect(screen.queryByTestId('review-section-mission')).toBeNull();
  });

  it('renders all four review sections against the mixed-sources fixture', () => {
    render(<MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="admin" />);

    expect(screen.getByTestId('mission-ledger-review-intro')).toBeDefined();
    expect(screen.getByTestId('review-section-mission')).toBeDefined();
    expect(screen.getByTestId('review-section-pillars')).toBeDefined();
    expect(screen.getByTestId('review-section-aspirations')).toBeDefined();
    expect(screen.getByTestId('review-section-voice')).toBeDefined();

    // All three sources are rendered as badges somewhere in the tree.
    expect(screen.getAllByTestId('source-attribution-imported_irs_990').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('source-attribution-imported_candid').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('source-attribution-imported_website').length).toBeGreaterThan(0);
  });

  it('toggles a pillar into edit mode and persists the patch in local state', () => {
    render(<MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="admin" />);

    const firstPillar = reviewFlowMixedSourcesFixture.pillars[0];
    const editBtn = screen.getByTestId(`review-control-edit-pillar-${firstPillar.id}`);
    fireEvent.click(editBtn);

    const nameInput = screen.getByTestId(`pillar-name-input-${firstPillar.id}`) as HTMLInputElement;
    expect(nameInput.value).toBe(firstPillar.name);
    fireEvent.change(nameInput, { target: { value: 'Renamed Pillar' } });
    // After editing, the input keeps the new value.
    expect(
      (screen.getByTestId(`pillar-name-input-${firstPillar.id}`) as HTMLInputElement).value,
    ).toBe('Renamed Pillar');
  });

  it('discarding a row visually subdues it but does not remove the chrome', () => {
    render(<MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="admin" />);
    const aspiration = reviewFlowMixedSourcesFixture.aspirations[0];
    fireEvent.click(screen.getByTestId(`review-control-discard-aspiration-${aspiration.id}`));

    const rowFrame = screen.getByTestId(`review-row-aspiration-${aspiration.id}`);
    expect(rowFrame).toBeDefined();
    // The discard control reflects the aria-pressed state.
    expect(
      screen
        .getByTestId(`review-control-discard-aspiration-${aspiration.id}`)
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('bulk accept walks idle → confirming → accepted', () => {
    render(<MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="admin" />);

    // Idle state: the "Accept starter Ledger" button is present.
    fireEvent.click(screen.getByTestId('mission-ledger-review-accept'));
    // Confirming state: confirm + cancel rendered, idle button gone.
    expect(screen.getByTestId('mission-ledger-review-confirm')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-review-cancel')).toBeDefined();

    fireEvent.click(screen.getByTestId('mission-ledger-review-confirm'));

    // Terminal accepted state.
    expect(screen.getByTestId('mission-ledger-review-accepted')).toBeDefined();
    expect(screen.getByText(/Starter mission accepted/i)).toBeDefined();
  });

  it('redacts the voice profile for volunteers', () => {
    render(
      <MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="volunteer" />,
    );
    expect(screen.getByTestId('review-section-voice')).toBeDefined();
    expect(screen.getByText(/voice profile is admin-only/i)).toBeDefined();
    // The voice tone descriptors must not leak through.
    expect(screen.queryByText(/Lead with the population served/i)).toBeNull();
  });

  it('renders the donor empty state without exposing any review chrome', () => {
    render(<MissionLedgerReviewFlow snapshot={reviewFlowMixedSourcesFixture} viewerRole="donor" />);
    expect(screen.getByTestId('mission-ledger-review-donor-empty')).toBeDefined();
    expect(screen.queryByTestId('review-section-mission')).toBeNull();
    expect(screen.queryByTestId('mission-ledger-review-accept')).toBeNull();
  });
});
