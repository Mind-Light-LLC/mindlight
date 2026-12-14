import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingLegalScreen } from './LandingLegalScreen';

describe('LandingLegalScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Privacy, Terms, and Legal tabs with arrow-key navigation, copyright notice, and return buttons', () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const onSelectTab = vi.fn();
    const onBackToHome = vi.fn();

    render(
      <MemoryRouter>
        <LandingLegalScreen
          activeTab="privacy"
          onSelectTab={onSelectTab}
          onBackToHome={onBackToHome}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    expect(document.title).toBe('Privacy Policy | Mind Light');
    expect(
      screen.getByText('© 2026 Mind Light, P.B.C. · mindlight.studio · US-FED & US-CA'),
    ).toBeInTheDocument();

    const privacyTab = screen.getByRole('tab', { name: 'Privacy' });
    const termsTab = screen.getByRole('tab', { name: 'Terms' });
    const legalTab = screen.getByRole('tab', { name: 'Legal' });

    expect(privacyTab).toHaveAttribute('aria-selected', 'true');
    expect(termsTab).toHaveAttribute('aria-selected', 'false');
    expect(legalTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.keyDown(privacyTab, { key: 'ArrowRight' });
    expect(onSelectTab).toHaveBeenCalledWith('terms');

    fireEvent.keyDown(privacyTab, { key: 'ArrowLeft' });
    expect(onSelectTab).toHaveBeenCalledWith('legal');

    fireEvent.click(termsTab);
    expect(onSelectTab).toHaveBeenCalledWith('terms');

    const returnButtons = screen.getAllByRole('button', { name: 'Go back to homepage' });
    expect(returnButtons).toHaveLength(2);

    fireEvent.click(returnButtons[0]);
    expect(onBackToHome).toHaveBeenCalledTimes(1);

    fireEvent.click(returnButtons[1]);
    expect(onBackToHome).toHaveBeenCalledTimes(2);
  });
});
