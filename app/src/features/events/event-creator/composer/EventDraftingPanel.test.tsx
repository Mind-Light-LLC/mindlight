import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EventDraftingPanel, EventOrgSummaryCard } from './EventDraftingPanel';

describe('EventDraftingPanel', () => {
  const ctx = {
    orgName: 'San Lorenzo Family Help Center',
    causeLabel: 'Food Security · Hayward, CA',
    missionSummary: 'Distributing nutritious food to Alameda County families.',
    recentNotes: [
      { when: 'Granola · Dec 9', summary: 'Need 40 volunteers for holiday food boxes' },
    ],
    seasonalPattern: 'December 2026',
  };

  it('renders the live org signals while Phil drafts the event', () => {
    render(<EventDraftingPanel orgContext={ctx} pastEventCount={2} accent="#c2410c" />);

    expect(
      screen.getByText(/Phil is drafting your event for San Lorenzo Family Help Center/),
    ).toBeTruthy();
    expect(screen.getByText(/Distributing nutritious food/)).toBeTruthy();
    expect(screen.getByText(/Need 40 volunteers/)).toBeTruthy();
    expect(screen.getByText(/2 prior events on record/)).toBeTruthy();
  });

  it('renders the right-hand org context summary card', () => {
    render(<EventOrgSummaryCard orgContext={ctx} pastEventCount={1} accent="#c2410c" />);

    expect(screen.getByText(/What Phil knows about San Lorenzo Family Help Center/)).toBeTruthy();
    expect(screen.getByText(/Granola · Dec 9/)).toBeTruthy();
  });
});
