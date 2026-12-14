import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RemovedList } from './RemovedList';
import { FIXTURE_EXPECTED_COPY, FIXTURE_LOADED } from './storeSharing.fixtures';

describe('RemovedList', () => {
  afterEach(cleanup);

  it('renders struck-through items with hidden Removed prefix and count', () => {
    const items = FIXTURE_LOADED.reviews['ws-landlord-outreach'].removed;
    const { container } = render(<RemovedList items={items} />);

    expect(screen.getByText(FIXTURE_EXPECTED_COPY.removedCount)).toBeInTheDocument();
    const struck = container.querySelectorAll('s');
    expect(struck).toHaveLength(4);
    expect(struck[0].textContent).toBe('Card filter: Alder Court Apartments');
    expect(screen.getAllByText('Removed:')).toHaveLength(4);
  });

  it('uses singular count and empty state copy', () => {
    const one = FIXTURE_LOADED.reviews['ws-landlord-outreach'].removed.slice(0, 1);
    const { rerender } = render(<RemovedList items={one} />);
    expect(screen.getByText('1 item')).toBeInTheDocument();

    rerender(<RemovedList items={[]} />);
    expect(screen.getByText('0 items')).toBeInTheDocument();
    expect(screen.getByText('Phil removed nothing from this pack.')).toBeInTheDocument();
  });
});
