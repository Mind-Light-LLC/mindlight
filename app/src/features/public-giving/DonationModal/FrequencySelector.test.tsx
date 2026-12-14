/**
 * Render tests for the gift-cadence control.
 *
 * `DonationModal.test.tsx` deliberately avoids React rendering because the full
 * modal's import tree OOMs the runner. `FrequencySelector` has no such tree (one
 * erased type import and one constants module), so the real component can be
 * mounted here, which is what makes this a check of the shipped control rather
 * than a restatement of its logic.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FrequencySelector from './FrequencySelector';

describe('FrequencySelector', () => {
  it('renders the four cadences as one labelled radiogroup', () => {
    render(<FrequencySelector frequency="once" setFrequency={() => {}} />);

    expect(screen.getByRole('radiogroup', { name: 'Gift frequency' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    ['Once', 'Monthly', 'Quarterly', 'Yearly'].forEach((label) => {
      expect(screen.getByRole('radio', { name: label })).toBeInTheDocument();
    });
  });

  it('marks exactly the selected cadence as checked', () => {
    render(<FrequencySelector frequency="monthly" setFrequency={() => {}} />);

    expect(screen.getByRole('radio', { name: 'Monthly' })).toBeChecked();
    ['Once', 'Quarterly', 'Yearly'].forEach((label) => {
      expect(screen.getByRole('radio', { name: label })).not.toBeChecked();
    });
  });

  it('reports the chosen cadence upward', async () => {
    const setFrequency = vi.fn();
    render(<FrequencySelector frequency="once" setFrequency={setFrequency} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Quarterly' }));

    expect(setFrequency).toHaveBeenCalledWith('quarterly');
  });

  it('gives every option a 44px touch target', () => {
    // These sit on a donation form reached mostly from a phone, where the map
    // lives. A cadence mis-tapped for a recurring gift is a real charge.
    render(<FrequencySelector frequency="once" setFrequency={() => {}} />);

    screen.getAllByRole('radio').forEach((option) => {
      expect(option).toHaveStyle({ minHeight: '44px' });
    });
  });
});
