// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import { CollateralSubsection } from './CollateralSubsection';

const sampleEvents = [
  {
    id: 'evt-spring',
    title: 'Spring Benefit Dinner',
    event_date: '2099-05-14T18:30:00Z',
    location: 'Fort Mason, Building C',
  },
  {
    id: 'evt-fall',
    title: 'Autumn Harvest Gala',
    event_date: '2099-10-12T18:00:00Z',
    location: { name: 'Conservatory of Flowers' },
  },
];

describe('CollateralSubsection', () => {
  it('shows the event record and says print files are not saved', () => {
    render(
      <WorkspaceDataProvider
        nonprofit={{ id: 'np-1', name: 'Bayview Community Kitchen', ein: '94-3182904' }}
        user={{ id: 'u-1' }}
        profile={{ id: 'u-1', user_type: 'nonprofit_admin' }}
        team={[]}
        events={sampleEvents}
        donations={[]}
        volunteers={[]}
        invitations={[]}
        rsvps={[]}
        tickets={[]}
        refresh={vi.fn()}
      >
        <CollateralSubsection events={sampleEvents} />
      </WorkspaceDataProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Print and Collateral' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Collateral' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Preview' })).toBeTruthy();
    expect(screen.getByText('No program is saved for this event.')).toBeTruthy();
    expect(screen.getByText('No badge file is saved.')).toBeTruthy();
    expect(screen.getByText('No social post is saved.')).toBeTruthy();
    expect(screen.getByText('Bayview Community Kitchen · EIN 94-3182904')).toBeTruthy();
    expect(screen.queryByText(/Phil drafted/)).toBeNull();
    expect(screen.queryByText('Ready')).toBeNull();
    expect(screen.queryByText(/Annual Gala and Benefit Auction/)).toBeNull();

    const select = screen.getByLabelText('Event filter for collateral');
    fireEvent.click(select);
    fireEvent.click(screen.getByRole('option', { name: 'Autumn Harvest Gala' }));
    expect(screen.getByText(/PRINT AND COLLATERAL · Autumn Harvest Gala/i)).toBeTruthy();
  });

  it('does not invent an event when the organization has none', () => {
    render(<CollateralSubsection events={[]} />);
    expect(screen.getByText('No events yet')).toBeTruthy();
    expect(screen.queryByText(/Annual Gala/)).toBeNull();
    expect(screen.queryByText('Your Organization · EIN on file in Settings')).toBeNull();
  });
});
