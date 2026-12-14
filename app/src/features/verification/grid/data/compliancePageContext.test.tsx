import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { CompliancePageDataValue, useCompliancePageData } from './compliancePageContext';
import { compliancePageFixture } from './compliancePageFixture';

describe('compliance page context', () => {
  it('hands cards a value built elsewhere, and throws outside a provider', () => {
    const fixture = compliancePageFixture();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <CompliancePageDataValue value={fixture}>{children}</CompliancePageDataValue>
    );
    expect(renderHook(() => useCompliancePageData(), { wrapper }).result.current).toBe(fixture);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useCompliancePageData())).toThrow(/CompliancePageDataProvider/);
  });
});
