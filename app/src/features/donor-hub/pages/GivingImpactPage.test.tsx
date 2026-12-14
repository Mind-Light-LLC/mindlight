import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GivingImpactPage from './GivingImpactPage';

describe('GivingImpactPage', () => {
  it('renders the honest empty state copy exactly', () => {
    render(<GivingImpactPage />);
    expect(screen.getByRole('heading', { name: 'Impact' })).toBeInTheDocument();
    expect(screen.getByText('Impact stories arrive with your first gift')).toBeInTheDocument();
    expect(
      screen.getByText(
        'After a completed gift, updates from the organizations you support will appear here. We only show what actually happened.',
      ),
    ).toBeInTheDocument();
  });
});
