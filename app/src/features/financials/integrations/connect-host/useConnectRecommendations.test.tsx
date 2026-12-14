import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useConnectRecommendations } from './useConnectRecommendations';

describe('useConnectRecommendations', () => {
  it('ranks the bank and books floor when no workspace record is mounted', () => {
    const { result } = renderHook(() => useConnectRecommendations(new Set()));
    expect(result.current.signals.giftCount).toBeUndefined();
    expect(result.current.reasons.get('plaid')).toBe('No bank is connected.');
    expect(result.current.reasons.get('quickbooks')).toBe('No books are connected.');
  });

  it('omits a tool that is already connected', () => {
    const { result } = renderHook(() => useConnectRecommendations(new Set(['plaid'])));
    expect(result.current.reasons.has('plaid')).toBe(false);
    expect(result.current.reasons.get('quickbooks')).toBe('No books are connected.');
  });
});
