import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useLocaleDirection } from './useLocaleDirection';
import { i18n } from './i18n';

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('useLocaleDirection', () => {
  it('returns ltr for an LTR locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    const { result } = renderHook(() => useLocaleDirection());
    expect(result.current.dir).toBe('ltr');
    expect(result.current.isRtl).toBe(false);
  });

  it('returns rtl for an RTL locale', async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    const { result } = renderHook(() => useLocaleDirection());
    expect(result.current.dir).toBe('rtl');
    expect(result.current.isRtl).toBe(true);
  });
});
