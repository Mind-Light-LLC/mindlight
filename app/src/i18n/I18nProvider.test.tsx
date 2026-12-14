import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from './I18nProvider';
import { i18n } from './i18n';

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('I18nProvider', () => {
  it('applies lang and dir for an LTR locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    render(
      <I18nProvider>
        <span>child</span>
      </I18nProvider>,
    );
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
  });

  it('flips lang and dir to RTL when an RTL locale becomes active', async () => {
    render(
      <I18nProvider>
        <span>child</span>
      </I18nProvider>,
    );
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    expect(document.documentElement.getAttribute('lang')).toBe('ar');
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
  });
});
