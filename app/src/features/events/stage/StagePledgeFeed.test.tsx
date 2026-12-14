import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { StagePledgeFeed } from './StagePledgeFeed';

describe('StagePledgeFeed', () => {
  it('says no pledges have arrived instead of inventing donors', () => {
    render(
      <MemoryRouter>
        <StagePledgeFeed pledges={[]} eventId="ev-1" />
      </MemoryRouter>,
    );
    expect(screen.getByText('No pledges have come in on this stage.')).toBeInTheDocument();
    expect(screen.getByText('No giving code is saved for this event')).toBeInTheDocument();
    expect(screen.queryByText(/Sterling/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\$25,000/)).not.toBeInTheDocument();
  });

  it('shows a pledge only when one was sent to the stage', () => {
    render(
      <MemoryRouter>
        <StagePledgeFeed
          pledges={[
            {
              id: 'p-1',
              paddleNumber: '12',
              donorName: 'Recorded guest',
              amount: 40,
              timestamp: 'Just now',
            },
          ]}
          eventId="ev-1"
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Recorded guest')).toBeInTheDocument();
    expect(screen.getByText('+$40')).toBeInTheDocument();
    expect(screen.queryByText('No pledges have come in on this stage.')).not.toBeInTheDocument();
  });
});
