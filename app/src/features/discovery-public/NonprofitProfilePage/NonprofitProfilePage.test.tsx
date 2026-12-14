import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NonprofitProfilePage } from './NonprofitProfilePage';

const navigateMock = vi.fn();
const useParamsMock = vi.fn();
const useDiscoveryProfileMock = vi.fn();

vi.mock('react-router', () => ({
  useNavigate: () => navigateMock,
  useParams: () => useParamsMock(),
}));

vi.mock('../DiscoveryProfileSheet/hooks/useDiscoveryProfile', () => ({
  useDiscoveryProfile: (routeId: string | null) => useDiscoveryProfileMock(routeId),
}));

vi.mock('@components/ui/PageMeta', () => ({
  SITE: { url: 'https://www.mindlight.studio' },
  default: ({ title }: { title: string }) => <div data-testid="page-meta" data-title={title} />,
}));

describe('NonprofitProfilePage', () => {
  afterEach(() => {
    cleanup();
    navigateMock.mockReset();
    useParamsMock.mockReset();
    useDiscoveryProfileMock.mockReset();
  });

  it('renders loading state while profile resolves', () => {
    useParamsMock.mockReturnValue({ id: 'org-1' });
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: null,
      isLoading: true,
      isError: false,
    });
    render(<NonprofitProfilePage />);
    expect(screen.getByText(/LOADING/i)).toBeTruthy();
  });

  it('renders not-found state and navigates to map', () => {
    useParamsMock.mockReturnValue({ id: 'missing-org' });
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: null,
      isLoading: false,
      isError: true,
    });
    render(<NonprofitProfilePage />);
    expect(screen.getByText('Organization not found')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Explore the Discovery Map/i }));
    expect(navigateMock).toHaveBeenCalledWith('/map');
  });

  it('renders organization summary and website link when loaded', () => {
    useParamsMock.mockReturnValue({ id: 'example-org' });
    useDiscoveryProfileMock.mockReturnValue({
      nonprofit: {
        id: 'org-1',
        name: 'Example Org',
        category: 'Education',
        location: 'Austin, TX',
        mission_statement: 'Adult literacy classes.',
        website_url: 'https://example.org',
      },
      isLoading: false,
      isError: false,
    });
    render(<NonprofitProfilePage />);
    expect(screen.getByRole('heading', { name: 'Example Org' })).toBeTruthy();
    expect(screen.getByText('Adult literacy classes.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Visit website/i })).toHaveAttribute(
      'href',
      'https://example.org',
    );
    fireEvent.click(screen.getByRole('button', { name: /Explore the Discovery Map/i }));
    expect(navigateMock).toHaveBeenCalledWith('/map');
  });
});
