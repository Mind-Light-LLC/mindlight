import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStakeholderPrincipal } from './StakeholderPrincipalContext';
import {
  TEST_ORG_DISCIPLINE_ITEMS,
  TestOrgDisciplinePreviewProvider,
  isTestNonprofitDisciplinePreviewAllowed,
  useTestOrgDisciplinePreview,
} from './TestOrgDisciplinePreviewContext';

describe('TestOrgDisciplinePreviewContext', () => {
  it('gates preview strictly to Mind Light Ring 0 test nonprofits and respects kill switch', () => {
    expect(
      isTestNonprofitDisciplinePreviewAllowed({ nonprofitId: 'mind-light-test-nonprofit' }),
    ).toBe(true);
    expect(isTestNonprofitDisciplinePreviewAllowed({ nonprofitId: 'horizons-nonprofit' })).toBe(
      true,
    );
    expect(
      isTestNonprofitDisciplinePreviewAllowed({
        nonprofitId: 'mind-light-test-nonprofit',
        killSwitchDisabled: true,
      }),
    ).toBe(false);
    expect(isTestNonprofitDisciplinePreviewAllowed({ nonprofitId: 'real-customer-org' })).toBe(
      false,
    );
    expect(TEST_ORG_DISCIPLINE_ITEMS).toHaveLength(6);
  });

  it('synthesizes scoped principal context when switching disciplines on test nonprofit', () => {
    const onResetTab = vi.fn();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <TestOrgDisciplinePreviewProvider
        enabled
        realNonprofitId="mind-light-test-nonprofit"
        nonprofitName="Mind Light Test Nonprofit"
        userId="u-1"
        onResetTab={onResetTab}
      >
        {children}
      </TestOrgDisciplinePreviewProvider>
    );

    const { result } = renderHook(
      () => ({
        preview: useTestOrgDisciplinePreview(),
        principal: useStakeholderPrincipal(),
      }),
      { wrapper },
    );

    expect(result.current.preview.enabled).toBe(true);
    expect(result.current.principal.principalKind).toBeNull();

    act(() => {
      result.current.preview.selectDiscipline('foundation');
    });

    expect(onResetTab).toHaveBeenCalledWith('home');
    expect(result.current.preview.activeDiscipline).toBe('foundation');
    expect(result.current.principal.principalKind).toBe('foundation');
    expect(result.current.principal.targetNonprofitId).toBe('mind-light-test-nonprofit');
    expect(result.current.principal.workspaceScopeId).toBe('mind-light-test-nonprofit');
  });
});
