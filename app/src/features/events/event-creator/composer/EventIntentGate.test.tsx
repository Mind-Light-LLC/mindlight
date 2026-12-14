import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EventIntentGate } from './EventIntentGate';

describe('EventIntentGate', () => {
  it('asks what type of event first, lists previous events, and lets orgs connect Eventbrite', () => {
    const onSelectChoice = vi.fn();
    const onDraftWithPhil = vi.fn();
    const onStartBlank = vi.fn();
    const onSeedFromPast = vi.fn();
    const onConnectPlatform = vi.fn();

    render(
      <EventIntentGate
        orgName="San Lorenzo Family Help Center"
        accent="#c2410c"
        selectedChoice="fundraiser_gala"
        loadingPastEvents={false}
        pastEvents={[
          {
            id: 'evt-1',
            title: 'Holiday Food Box Packing',
            eventDate: '2025-12-15T18:00:00Z',
            location: 'Hayward Pantry',
            description: 'Pack holiday boxes for local families.',
            eventType: 'free',
            ticketPrice: '',
            maxCapacity: '60',
            headerImageUrl: '',
            isVirtual: false,
            virtualLink: '',
            attendees: 42,
            sourcePlatform: 'mindlight',
          },
        ]}
        onSelectChoice={onSelectChoice}
        onDraftWithPhil={onDraftWithPhil}
        onStartBlank={onStartBlank}
        onSeedFromPast={onSeedFromPast}
        onConnectPlatform={onConnectPlatform}
      />,
    );

    expect(screen.getByText('What type of event are you having?')).toBeTruthy();

    fireEvent.click(screen.getByText('Community or volunteer day'));
    expect(onSelectChoice).toHaveBeenCalledWith('community_volunteer');

    fireEvent.click(screen.getByText('Holiday Food Box Packing'));
    expect(onSeedFromPast).toHaveBeenCalledWith(expect.objectContaining({ id: 'evt-1' }));

    fireEvent.click(screen.getByRole('button', { name: 'Connect Eventbrite' }));
    fireEvent.change(screen.getByLabelText('Eventbrite organizer URL'), {
      target: { value: 'https://www.eventbrite.com/o/san-lorenzo-food-bank' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link Eventbrite' }));
    expect(onConnectPlatform).toHaveBeenCalledWith(
      'eventbrite',
      'https://www.eventbrite.com/o/san-lorenzo-food-bank',
    );
  });
});
