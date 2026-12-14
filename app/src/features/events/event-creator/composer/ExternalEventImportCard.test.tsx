import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ExternalEventImportCard } from './ExternalEventImportCard';

describe('ExternalEventImportCard', () => {
  it('links an Eventbrite organizer page and shows linked status', () => {
    const onConnectPlatform = vi.fn();
    render(<ExternalEventImportCard accent="#c2410c" onConnectPlatform={onConnectPlatform} />);

    fireEvent.click(screen.getByRole('button', { name: 'Connect Eventbrite' }));
    fireEvent.change(screen.getByLabelText('Eventbrite organizer URL'), {
      target: { value: 'https://www.eventbrite.com/o/san-lorenzo-food-bank' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link Eventbrite' }));

    expect(onConnectPlatform).toHaveBeenCalledWith(
      'eventbrite',
      'https://www.eventbrite.com/o/san-lorenzo-food-bank',
    );
    expect(screen.getByRole('button', { name: 'Eventbrite linked' })).toBeTruthy();
  });
});
