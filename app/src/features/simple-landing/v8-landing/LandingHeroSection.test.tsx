import { createRef } from 'react';
import { MemoryRouter } from 'react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HERO_NONPROFIT_TYPES, LandingHeroSection } from './LandingHeroSection';

vi.mock('../components/NonprofitPicker', () => ({
  NonprofitPicker: ({
    placeholder,
    renderFooter,
  }: {
    placeholder?: string;
    renderFooter?: (args: { query: string; searchFailed: boolean }) => React.ReactNode;
  }) => (
    <div>
      <input data-testid="hero-picker" placeholder={placeholder} />
      {renderFooter?.({ query: 'Bright Harbor', searchFailed: false })}
    </div>
  ),
}));

describe('LandingHeroSection', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders the We Service headline carousel, mission subcopy, enlarged Text Phil button, and reel Play/Pause toggle', () => {
    const onPick = vi.fn();
    vi.stubGlobal('scrollTo', vi.fn());

    render(
      <MemoryRouter>
        <LandingHeroSection
          onPick={onPick}
          reducedMotion
          heroScrimRef={createRef<HTMLDivElement>()}
          heroContentRef={createRef<HTMLDivElement>()}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Workspace and record for nonprofits/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Schedule a meeting/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Explore Workspace/i })).toBeNull();

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent(/We Service\s*Food Banks\./i);
    const carousel = screen.getByTestId('hero-nonprofit-carousel');
    for (const label of HERO_NONPROFIT_TYPES) {
      expect(carousel).toHaveTextContent(label);
    }
    expect(
      screen.getByText(
        'Bridging technology and goodwill so your team stays focused on the mission.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('hero-picker')).toHaveAttribute(
      'placeholder',
      'Search for your nonprofit by name or EIN...',
    );

    const textPhilBtn = screen.getByRole('button', { name: /Text Phil/i });
    expect(textPhilBtn).toHaveStyle({ minHeight: '50px' });
    fireEvent.click(textPhilBtn);

    const toggleBtn = screen.getByRole('button', { name: 'Play' });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Scroll down to workspace' }));
  });

  it('rotates vertically through all ICP nonprofit types', () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter>
        <LandingHeroSection
          onPick={vi.fn()}
          reducedMotion={false}
          heroScrimRef={createRef<HTMLDivElement>()}
          heroContentRef={createRef<HTMLDivElement>()}
        />
      </MemoryRouter>,
    );

    const assertActiveSector = (activeLabel: string) => {
      for (const label of HERO_NONPROFIT_TYPES) {
        expect(screen.getByText(label)).toHaveAttribute(
          'aria-hidden',
          label === activeLabel ? 'false' : 'true',
        );
      }
    };

    assertActiveSector('Food Banks.');

    for (let idx = 1; idx < HERO_NONPROFIT_TYPES.length; idx += 1) {
      act(() => {
        vi.advanceTimersByTime(2600);
      });
      assertActiveSector(HERO_NONPROFIT_TYPES[idx]);
    }

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    assertActiveSector('Food Banks.');
  });
});
