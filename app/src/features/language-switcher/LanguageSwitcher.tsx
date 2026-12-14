/**
 * LanguageSwitcher: an accessible control to pick the interface locale.
 *
 * Auto-detection of the browser language is handled by the i18next detector;
 * this control lets the user override it and persists the choice TWO ways:
 *   - localStorage, written by `i18n.changeLanguage` through the detector cache
 *     (works for anonymous donors, no backend), and
 *   - the signed-in user's profile (`profiles.preferred_locale`) via the existing
 *     `localizationApi`, so the choice follows them across devices.
 * On first load it also reads the profile preference (when signed in) and syncs
 * the UI to it once, so a cross-device preference wins over local detection.
 *
 * A `glassPill` variant lets it sit in the map chrome glass system. No `any`.
 * Explicit `Props`. No em dashes.
 */

import { useEffect, useId, useRef } from 'react';
import type { CSSProperties } from 'react';
import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { localizationApi } from '@api';
import { useProfile } from '@contexts/UserProfileContext';
import CustomSelect, { type CustomSelectChangeEvent } from '@components/ui/CustomSelect';
import {
  LOCALE_LABELS,
  SUPPORTED_LOCALES,
  resolveSupportedLocale,
  type SupportedLocale,
} from '@/i18n';
import styles from './LanguageSwitcher.module.css';

export interface LanguageSwitcherProps {
  /** `glassPill` wraps the control in the discovery glass chrome for map use. */
  variant?: 'glassPill' | 'default';
  className?: string;
}

/**
 * The glass pill sits at the bottom edge of the map sidebar (a scroll
 * container), so its options menu opens upward to stay inside the panel.
 * Stable module-level object so CustomSelect never sees a fresh identity.
 */
const GLASS_PILL_MENU_POSITION: CSSProperties = {
  top: 'auto',
  bottom: 'calc(100% + 0.45rem)',
};

/** Read a supported preferred locale off the profile row, or null when absent/unsupported. */
function readPreferredLocale(profile: Record<string, unknown> | null): SupportedLocale | null {
  const raw =
    profile && typeof profile.preferred_locale === 'string' ? profile.preferred_locale.trim() : '';
  if (!raw) return null;
  const base = raw.toLowerCase().split('-')[0];
  return (SUPPORTED_LOCALES as readonly string[]).includes(base) ? (base as SupportedLocale) : null;
}

export function LanguageSwitcher({ variant = 'default', className }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation('common');
  const { profile } = useProfile();
  const profileId = typeof profile?.id === 'string' ? profile.id : null;
  const selectId = useId();

  // Apply the profile-stored preference once on first load (signed-in,
  // cross-device). After this fires, a manual pick wins and a later profile
  // refetch never overrides the fresh choice.
  const profileSyncedRef = useRef(false);
  useEffect(() => {
    if (profileSyncedRef.current) return;
    const stored = readPreferredLocale(profile);
    if (!stored) return;
    profileSyncedRef.current = true;
    if (stored !== resolveSupportedLocale(i18n.language)) {
      void i18n.changeLanguage(stored);
    }
  }, [profile, i18n]);

  const current = resolveSupportedLocale(i18n.language);

  const handleChange = (event: CustomSelectChangeEvent) => {
    const next = resolveSupportedLocale(event.target.value);
    profileSyncedRef.current = true;
    // Writes the localStorage cache through the detector and re-renders instantly.
    void i18n.changeLanguage(next);
    // Persist to the profile too when signed in (survives across devices).
    if (profileId) {
      void localizationApi.updateProfileLocalization(profileId, { preferredLocale: next });
    }
  };

  const isGlassPill = variant === 'glassPill';
  const wrapperClass = [
    styles.switcher,
    isGlassPill ? `${styles.glassPill} discoveryGlassPanel discoveryGlassPill` : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={wrapperClass}>
      {isGlassPill ? <Globe size={12} className={styles.globeIcon} aria-hidden /> : null}
      {/* Screen-reader label. Translated, because the one control a person uses
          to escape a language they cannot read must not be announced only in
          that language. */}
      <label htmlFor={selectId} className={styles.srOnly}>
        {t('language')}
      </label>
      <CustomSelect
        id={selectId}
        className={styles.select}
        // Account menu / auth footers sit on light chrome. `chip` starts
        // borderless; the module CSS then strips the remaining field paint so
        // the trigger reads as a label next to the Globe, not a nested gray box.
        // Map glass keeps its own !important re-skin over the same chip base.
        variant="chip"
        value={current}
        onChange={handleChange}
        menuStyle={isGlassPill ? GLASS_PILL_MENU_POSITION : undefined}
      >
        {SUPPORTED_LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {LOCALE_LABELS[locale]}
          </option>
        ))}
      </CustomSelect>
    </div>
  );
}
