# Language switcher feature

The interface-locale picker for the language-agnostic i18n foundation. Auto-detection of the browser language is handled by the i18next detector; this control lets the user override it and persists the choice two ways: localStorage (via the detector, works for anonymous donors) and, when signed in, `profiles.preferred_locale` via the existing `localizationApi` (follows the user across devices).

## Exports (import via `@features/language-switcher` only, no deep imports)

- `LanguageSwitcher`: an accessible `<select>` of the supported locales. Props: `variant?: 'glassPill' | 'default'` (glassPill sits in the map glass chrome), `className?`. Reflects the active locale, persists on change, and syncs from the profile preference once on load.

## Notes

- The locale model and the react-i18next instance live in `@/i18n` (infrastructure, not a feature). This feature only renders the picker.
- Persistence reuses `localizationApi.updateProfileLocalization` and the existing `profiles.preferred_locale` column; it adds no new migration.
- Mounted in the Discovery Map sidebar footer (`DiscoverySearchPanel`) as the pilot surface.
