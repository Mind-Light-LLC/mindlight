import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { PhilCardsDataProvider, usePhilCardsRuntime } from './philCardsRuntime';
import type { PhilPageData } from './usePhilPageData';

describe('philCardsRuntime', () => {
  it('throws outside PhilCardsDataProvider and returns context inside it', () => {
    expect(() => renderHook(() => usePhilCardsRuntime())).toThrow(
      'Phil action cards must render inside PhilCardsDataProvider.',
    );

    const data = { nonprofitId: 'np-1' } as PhilPageData;
    const now = new Date('2026-11-16T12:00:00Z');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PhilCardsDataProvider data={data} now={now}>
        {children}
      </PhilCardsDataProvider>
    );
    const { result } = renderHook(() => usePhilCardsRuntime(), { wrapper });
    expect(result.current.data).toBe(data);
    expect(result.current.now).toBe(now);
  });
});
