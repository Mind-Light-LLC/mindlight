import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

import { MissionLedgerView } from './MissionLedgerView';
import {
  emptyMissionLedgerFixture,
  populatedMissionLedgerFixture,
} from './fixtures/missionLedgerFixture';

describe('MissionLedgerView', () => {
  it('renders every section against the populated fixture (admin)', () => {
    render(<MissionLedgerView snapshot={populatedMissionLedgerFixture} viewerRole="admin" />);

    expect(screen.getByTestId('mission-ledger-view')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-mission')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-pillars')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-aspirations')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-voice')).toBeDefined();

    // Bootstrap banner must NOT render on a populated snapshot.
    expect(screen.queryByTestId('mission-ledger-bootstrap-banner')).toBeNull();

    // The mission statement text is visible.
    expect(screen.getByText(/Unlock proof-grade transparency/i)).toBeDefined();

    // Every non-archived pillar renders.
    for (const pillar of populatedMissionLedgerFixture.pillars) {
      expect(screen.getByTestId(`pillar-${pillar.id}`)).toBeDefined();
    }

    // Every non-retired aspiration renders.
    for (const aspiration of populatedMissionLedgerFixture.aspirations) {
      expect(screen.getByTestId(`aspiration-${aspiration.id}`)).toBeDefined();
    }
  });

  it('renders the empty / bootstrap state against the empty fixture', () => {
    render(<MissionLedgerView snapshot={emptyMissionLedgerFixture} viewerRole="admin" />);

    // Bootstrap banner is present.
    expect(screen.getByTestId('mission-ledger-bootstrap-banner')).toBeDefined();
    expect(screen.getByText(/Phil is preparing your mission/i)).toBeDefined();

    // All four sections still render so the layout is stable.
    expect(screen.getByTestId('mission-ledger-section-mission')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-pillars')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-aspirations')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-section-voice')).toBeDefined();

    // Per-section empty copy is present.
    expect(screen.getByText(/Phil has not yet drafted a mission statement/i)).toBeDefined();
    expect(screen.getByText(/No pillars yet/i)).toBeDefined();
    expect(screen.getByText(/No aspirations recorded yet/i)).toBeDefined();
  });

  it('redacts the voice profile section for volunteers', () => {
    render(<MissionLedgerView snapshot={populatedMissionLedgerFixture} viewerRole="volunteer" />);

    // Section is still present so the layout is stable, but the
    // do/don't lists are redacted.
    expect(screen.getByTestId('mission-ledger-section-voice')).toBeDefined();
    expect(screen.getByText(/voice profile .* is admin-only/i)).toBeDefined();

    // No don't-list copy from the populated fixture leaks through.
    expect(screen.queryByText(/Do not imply traction the organization/i)).toBeNull();
  });
});
