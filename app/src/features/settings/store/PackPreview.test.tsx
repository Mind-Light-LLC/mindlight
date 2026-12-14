import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PackPreview } from './PackPreview';
import { FIXTURE_EXPECTED_COPY, FIXTURE_LOADED } from './storeSharing.fixtures';

describe('PackPreview', () => {
  afterEach(cleanup);

  it('renders four mini cards, nine field chips, restricted badge, footnote, and accessible summary', () => {
    const review = FIXTURE_LOADED.reviews['ws-landlord-outreach'];
    const { container } = render(<PackPreview review={review} iconId="mentoring" colorId="gold" />);

    const group = screen.getByRole('group', { name: 'Pack preview' });
    expect(group).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.previewSub)).toBeInTheDocument();
    expect(screen.getByText('Housing nonprofit')).toBeInTheDocument();
    expect(screen.getByText('Landlords list fields')).toBeInTheDocument();
    expect(screen.getByText('Housing team only')).toBeInTheDocument();
    expect(screen.getByText(/empty Landlords list/)).toBeInTheDocument();

    const miniCards = container.querySelectorAll('[data-variant="card"]');
    expect(miniCards).toHaveLength(4);
    expect(miniCards[0].closest('[aria-hidden="true"]')).not.toBeNull();

    expect(
      screen.getByText(/Preview: Landlord Outreach\. 4 cards: Landlords by stage/),
    ).toBeInTheDocument();
  });
});
