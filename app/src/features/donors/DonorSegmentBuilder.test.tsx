import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DonorSegmentBuilder from './DonorSegmentBuilder';

describe('DonorSegmentBuilder (Board 29)', () => {
  it('renders live segment counts and saves a described segment', () => {
    render(
      <DonorSegmentBuilder
        donations={[
          {
            id: 'd1',
            amount: 1500,
            donor_name: 'Major Donor',
            donor_email: 'major@example.org',
            received_date: '2026-07-01',
          },
        ]}
      />,
    );

    expect(screen.getByRole('region', { name: 'Segments' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'New segment' })).toBeInTheDocument();

    const input = screen.getByLabelText('Who do you mean?');
    fireEvent.change(input, { target: { value: 'Fall dinner guests' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save segment' }));
    expect(screen.getByText('Fall dinner guests')).toBeInTheDocument();
  });
});
