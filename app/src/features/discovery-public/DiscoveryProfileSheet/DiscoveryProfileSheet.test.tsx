import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiscoveryProfileSheet } from './DiscoveryProfileSheet';

const useDiscoveryProfileMock = vi.fn();

vi.mock('./hooks/useDiscoveryProfile', () => ({
  useDiscoveryProfile: (routeId: string | null) => useDiscoveryProfileMock(routeId),
}));

vi.mock('@components/ui/Modal', () => ({
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div data-testid="mock-modal">{children}</div> : null,
}));

vi.mock('./NonprofitSkeleton', () => ({
  default: () => <div>Loading profile</div>,
}));

describe('DiscoveryProfileSheet', () => {
  afterEach(() => {
    cleanup();
    useDiscoveryProfileMock.mockReset();
  });

  it('renders null when routeId is null', () => {
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: null,
      isLoading: false,
      isError: false,
    });
    const { container } = render(<DiscoveryProfileSheet routeId={null} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders loading and error states when open', () => {
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: null,
      isLoading: true,
      isError: false,
    });
    const { rerender } = render(<DiscoveryProfileSheet routeId="org-1" onClose={vi.fn()} />);
    expect(screen.getByText(/Loading profile/i)).toBeTruthy();

    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: null,
      isLoading: false,
      isError: true,
    });
    rerender(<DiscoveryProfileSheet routeId="org-1" onClose={vi.fn()} />);
    expect(screen.getByText(/couldn't load this organization profile/i)).toBeTruthy();
  });

  it('renders organization details and triggers onClose', () => {
    const onClose = vi.fn();
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: {
        id: 'org-1',
        name: 'Harbor Civic Arts',
        category: 'Arts',
        location: 'Oakland, CA',
        mission_statement: 'Youth arts workshops.',
        website_url: 'https://harborcivicarts.org',
      },
      isLoading: false,
      isError: false,
    });

    render(<DiscoveryProfileSheet routeId="org-1" onClose={onClose} />);
    expect(screen.getByText('Harbor Civic Arts')).toBeTruthy();
    expect(screen.getByText('Youth arts workshops.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Visit website/i })).toHaveAttribute(
      'href',
      'https://harborcivicarts.org',
    );

    fireEvent.click(screen.getByRole('button', { name: /Close profile/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
