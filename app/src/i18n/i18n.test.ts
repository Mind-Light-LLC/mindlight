import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from './i18n';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('i18n key resolution', () => {
  it('resolves a known map-chrome key in each pilot locale', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('mode.discover', { ns: 'mapChrome' })).toBe('Discover');

    await i18n.changeLanguage('es');
    expect(i18n.t('mode.discover', { ns: 'mapChrome' })).toBe('Descubrir');

    await i18n.changeLanguage('ar');
    expect(i18n.t('mode.discover', { ns: 'mapChrome' })).toBe('اكتشف');
  });

  it('falls back to the fallback-locale value when a key is missing in the active locale', async () => {
    // en carries the key; es deliberately does not. With fallbackLng=en the
    // lookup returns the English value, never the raw key string.
    i18n.addResourceBundle('en', 'fallbackProbe', { onlyInEnglish: 'English value' }, true, true);
    await i18n.changeLanguage('es');
    const value = i18n.t('onlyInEnglish', { ns: 'fallbackProbe' });
    expect(value).toBe('English value');
    expect(value).not.toContain('fallbackProbe');
  });

  it('interpolates a value placeholder without escaping', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('footer.matches', { ns: 'mapChrome', value: '1,200' })).toBe('1,200 matches');
  });
});
