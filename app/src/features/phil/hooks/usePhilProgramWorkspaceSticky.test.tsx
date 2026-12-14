import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PROGRAM_WORKSPACE_SOURCE_KIND } from '@lib/programWorkspace.constants';
import { TestOrgDisciplinePreviewProvider } from '@contexts/TestOrgDisciplinePreviewContext';
import { usePhilProgramWorkspaceSticky } from './usePhilProgramWorkspaceSticky';

describe('usePhilProgramWorkspaceSticky', () => {
  it('returns null when program id is absent outside stakeholder preview', () => {
    const { result } = renderHook(() => usePhilProgramWorkspaceSticky(null, 'np-1'));
    expect(result.current).toBeNull();
  });

  it('combines program workspace scope with active stakeholder discipline context', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <TestOrgDisciplinePreviewProvider
        enabled
        realNonprofitId="mind-light-test-nonprofit"
        nonprofitName="Mind Light Test Nonprofit"
      >
        {children}
      </TestOrgDisciplinePreviewProvider>
    );

    const { result } = renderHook(
      () => usePhilProgramWorkspaceSticky('prog-uuid-123', 'mind-light-test-nonprofit'),
      { wrapper },
    );
    expect(result.current).toEqual({
      kind: PROGRAM_WORKSPACE_SOURCE_KIND,
      programId: 'prog-uuid-123',
      nonprofitId: 'mind-light-test-nonprofit',
      orgComparisonAllowed: true,
      viewer_principal_kind: 'nonprofit',
      phil_stakeholder_role: 'ed_admin',
      stakeholder_discipline_preview: true,
    });
  });
});
