import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TestOrgDisciplinePreviewProvider } from '@contexts/TestOrgDisciplinePreviewContext';
import { useStakeholderStickySourceContext } from './useStakeholderStickySourceContext';

describe('useStakeholderStickySourceContext', () => {
  it('returns base sticky unchanged when preview and non-nonprofit principal are inactive', () => {
    const base = { kind: 'program_workspace', programId: 'prog-1' };
    const { result } = renderHook(() => useStakeholderStickySourceContext(base));
    expect(result.current).toEqual(base);
  });

  it('merges viewer_principal_kind and phil_stakeholder_role when test-org preview is active', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <TestOrgDisciplinePreviewProvider
        enabled
        realNonprofitId="mind-light-test-nonprofit"
        nonprofitName="Mind Light Test Nonprofit"
      >
        {children}
      </TestOrgDisciplinePreviewProvider>
    );

    const { result } = renderHook(() => useStakeholderStickySourceContext(null), { wrapper });
    expect(result.current).toEqual({
      viewer_principal_kind: 'nonprofit',
      phil_stakeholder_role: 'ed_admin',
      stakeholder_discipline_preview: true,
    });
  });
});
