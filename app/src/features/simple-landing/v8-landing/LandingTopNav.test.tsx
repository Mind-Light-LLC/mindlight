import { MemoryRouter, useLocation } from 'react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingTopNav } from './LandingTopNav';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

const useAuthMock = vi.fn();
const useProfileMock = vi.fn();

vi.mock('@api/domains/auth', () => ({
  signOutAuth: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => useAuthMock(),
  useAuthSession: () => useAuthMock(),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => useProfileMock(),
}));

describe('LandingTopNav', () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ user: null });
    useProfileMock.mockReturnValue({ profile: null, profileLoading: false });
  });

  it('matches light and dark window tones without a bottom border line and wires links', () => {
    const onOpenSchedule = vi.fn();
    vi.stubGlobal('scrollTo', vi.fn());

    const { container, rerender } = render(
      <MemoryRouter>
        <LandingTopNav navTone="hero" reducedMotion onOpenSchedule={onOpenSchedule} />
      </MemoryRouter>,
    );

    const navBar = container.querySelector('#site-nav') as HTMLElement;
    expect(navBar).toHaveAttribute('data-nav-tone', 'hero');
    expect(navBar.style.borderBottom).toBe('');
    const scrollTopBtn = screen.getByRole('button', { name: 'Scroll to top' });
    expect(scrollTopBtn).toHaveTextContent('Mind Light');
    expect(screen.getByTestId('mind-light-wordmark').querySelector('svg')).not.toBeNull();
    expect(scrollTopBtn.parentElement).toHaveStyle({ flex: '0 0 auto' });
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toHaveStyle({
      left: '50%',
    });
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-white.png',
    );
    expect(screen.getByTestId('landing-workspace-cta')).toHaveTextContent('Log in');

    rerender(
      <MemoryRouter>
        <LandingTopNav navTone="morning" reducedMotion onOpenSchedule={onOpenSchedule} />
      </MemoryRouter>,
    );
    expect(navBar).toHaveAttribute('data-nav-tone', 'morning');
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-black.png',
    );

    rerender(
      <MemoryRouter>
        <LandingTopNav navTone="white" reducedMotion onOpenSchedule={onOpenSchedule} />
      </MemoryRouter>,
    );
    expect(navBar).toHaveAttribute('data-nav-tone', 'white');
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-black.png',
    );

    rerender(
      <MemoryRouter>
        <LandingTopNav navTone="evening" reducedMotion onOpenSchedule={onOpenSchedule} />
      </MemoryRouter>,
    );
    expect(navBar).toHaveAttribute('data-nav-tone', 'evening');
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-white.png',
    );

    rerender(
      <MemoryRouter>
        <LandingTopNav navTone="closing" reducedMotion onOpenSchedule={onOpenSchedule} />
      </MemoryRouter>,
    );
    expect(navBar).toHaveAttribute('data-nav-tone', 'closing');
    expect(screen.getByAltText('Mind Light')).toHaveAttribute(
      'src',
      '/images/mind-light-mark-white.png',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Scroll to top' }));
    expect(window.scrollTo).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Pricing' }));

    fireEvent.click(screen.getByRole('button', { name: 'Schedule a meeting' }));
    expect(onOpenSchedule).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('replaces Log in with the Open dashboard account dropdown when signed in', async () => {
    useAuthMock.mockReturnValue({ user: { id: 'u-1' } });
    useProfileMock.mockReturnValue({
      profile: {
        user_type: 'nonprofit_admin',
        nonprofit_id: 'np-1',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-1' },
      },
      profileLoading: false,
    });

    render(
      <MemoryRouter>
        <LandingTopNav navTone="hero" reducedMotion onOpenSchedule={vi.fn()} />
      </MemoryRouter>,
    );

    await vi.waitFor(
      () => {
        expect(screen.getByTestId('landing-workspace-cta')).toHaveAttribute(
          'aria-haspopup',
          'menu',
        );
      },
      { timeout: 5000 },
    );
    fireEvent.click(screen.getByTestId('landing-workspace-cta'));

    expect(await screen.findByRole('menuitem', { name: 'Open dashboard' })).toHaveAttribute(
      'href',
      '/dashboard/np-1',
    );
    expect(screen.getByRole('menuitem', { name: 'My billing' })).toHaveAttribute(
      'href',
      '/billing',
    );
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeInTheDocument();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps Solutions dropdown open across pointer gap transit and pins on trigger click so items stay selectable', () => {
    vi.useFakeTimers();

    render(
      <MemoryRouter initialEntries={['/']}>
        <LandingTopNav navTone="morning" reducedMotion onOpenSchedule={vi.fn()} />
        <LocationProbe />
      </MemoryRouter>,
    );

    const trigger = screen.getByTestId('nav-solutions-trigger');
    const wrap = trigger.parentElement as HTMLElement;

    fireEvent.mouseEnter(wrap);
    expect(screen.getByTestId('nav-solutions-dropdown')).toBeInTheDocument();

    fireEvent.mouseLeave(wrap);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('nav-solutions-dropdown')).toBeInTheDocument();

    fireEvent.mouseEnter(wrap);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByTestId('nav-solutions-dropdown')).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByTestId('nav-solutions-dropdown')).toBeInTheDocument();

    fireEvent.mouseLeave(wrap);
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByTestId('nav-solutions-dropdown')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: /For Communities/i }));
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/solutions/communities');
    expect(screen.queryByTestId('nav-solutions-dropdown')).not.toBeInTheDocument();
  });
});
