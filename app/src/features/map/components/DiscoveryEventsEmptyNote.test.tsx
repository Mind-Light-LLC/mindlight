import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DiscoveryEventsEmptyNote } from './DiscoveryEventsEmptyNote';

const COPY = 'No events currently listed. Come back for an event near you soon!';

describe('DiscoveryEventsEmptyNote', () => {
  it('shows the empty-events note when Events mode is active and there are no events', () => {
    render(<DiscoveryEventsEmptyNote mode="events" eventCount={0} />);
    // Copy is split across <strong> + text node, so assert on the live region text.
    expect(screen.getByRole('status')).toHaveTextContent(COPY);
  });

  it('renders nothing when Events mode is active but events are present', () => {
    const { container } = render(<DiscoveryEventsEmptyNote mode="events" eventCount={3} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(/No events currently listed/i)).toBeNull();
  });

  it('renders nothing when not in Events mode, even with zero events', () => {
    const { container, rerender } = render(
      <DiscoveryEventsEmptyNote mode="discover" eventCount={0} />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<DiscoveryEventsEmptyNote mode="watch" eventCount={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});
