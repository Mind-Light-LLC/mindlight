import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useTranslation } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageSwitcher } from './LanguageSwitcher';
import { i18n } from '@/i18n';

// Signed-in profile so the persistence path is exercised.
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({
    profile: { id: 'user-1', preferred_locale: 'en' },
    profileLoading: false,
    fetchProfile: vi.fn(),
    clearProfile: vi.fn(),
  }),
}));

vi.mock('@api', () => ({
  localizationApi: {
    updateProfileLocalization: vi.fn(() => Promise.resolve({ data: null, error: null })),
  },
}));

import { localizationApi } from '@api';

/** A probe that renders a translated map-chrome string to prove instant re-render. */
function ModeProbe() {
  const { t } = useTranslation('mapChrome');
  return <span data-testid="probe">{t('mode.discover')}</span>;
}

afterEach(async () => {
  vi.clearAllMocks();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('LanguageSwitcher', () => {
  it('exposes an accessible, labeled control reflecting the active locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    render(<LanguageSwitcher />);
    // The control is the custom dropdown's trigger button (never a native <select>),
    // labeled via the sr-only <label for=...>; its text shows the active locale.
    const control = screen.getByLabelText(/language/i);
    expect(control.tagName.toLowerCase()).toBe('button');
    expect(control).toHaveTextContent('English');
  });

  it('changes the locale, persists to the profile, and re-renders strings instantly', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    render(
      <>
        <LanguageSwitcher />
        <ModeProbe />
      </>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('Discover');

    // Open the custom dropdown, then pick the Español option.
    fireEvent.click(screen.getByLabelText(/language/i));
    fireEvent.click(screen.getByRole('option', { name: 'Español' }));

    // Persists the choice to the profile (localStorage is handled by the detector).
    expect(localizationApi.updateProfileLocalization).toHaveBeenCalledWith('user-1', {
      preferredLocale: 'es',
    });

    // The translated string re-renders without a reload.
    await waitFor(() => expect(screen.getByTestId('probe').textContent).toBe('Descubrir'));
  });
});
