// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DonorProfilePanel from './DonorProfilePanel';

vi.mock('./ProfileHeader', () => ({
  default: ({ name }: { name: string }) => <div data-testid="profile-header">{name}</div>,
}));
vi.mock('./ProfileIdentity', () => ({
  default: () => <div data-testid="profile-identity" />,
}));
vi.mock('../DonorBriefGenerator', () => ({
  default: () => <div data-testid="donor-brief-generator" />,
}));
vi.mock('../donor-activity', () => ({
  ActivityTimeline: () => <div data-testid="activity-timeline" />,
  FollowUpList: () => <div data-testid="followup-list" />,
  LogInteractionForm: () => <div data-testid="log-interaction-form" />,
  buildActivityEntries: () => [],
  donorKeyFor: () => 'ada@example.org',
  donorLabelFor: () => 'Ada Lovelace',
  useDonorActivity: () => ({
    interactions: [],
    allTasks: [],
    followUps: [],
    loading: false,
    error: null,
    logInteraction: vi.fn(),
    completeFollowUp: vi.fn(),
    addFollowUp: vi.fn(),
  }),
}));

describe('DonorProfilePanel', () => {
  it('renders person sheet with identity, activity, follow-ups, and donor brief generator', () => {
    const onBack = vi.fn();
    render(
      <DonorProfilePanel
        donor={{ id: 'd1', name: 'Ada Lovelace', email: 'ada@example.org' }}
        donations={[]}
        onBack={onBack}
        nonprofitId="np-1"
      />,
    );

    expect(screen.getByText('THE PERSON')).toBeTruthy();
    expect(screen.getByTestId('profile-header')).toBeTruthy();
    expect(screen.getByTestId('donor-brief-generator')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Back to donors/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
