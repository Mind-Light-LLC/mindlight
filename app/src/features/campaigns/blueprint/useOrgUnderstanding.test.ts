import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useOrgUnderstanding } from './useOrgUnderstanding';

describe('useOrgUnderstanding', () => {
  it('returns null understanding and null live draft when disabled', async () => {
    const { result } = renderHook(() => useOrgUnderstanding('org-1', false));
    expect(result.current.understanding).toBeNull();
    expect(result.current.loading).toBe(false);
    const draft = await result.current.requestLiveDraft({
      mode: 'fundraising',
      campaignType: 'program',
      programId: null,
    });
    expect(draft).toBeNull();
  });
});
