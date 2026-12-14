import { useMemo } from 'react';
import { PROGRAM_WORKSPACE_SOURCE_KIND } from '@lib/programWorkspace.constants';
import { useStakeholderStickySourceContext } from './useStakeholderStickySourceContext';

/**
 * Persisted sticky `sourceContext` for embedded Phil surfaces (program workspace shell
 * plus active stakeholder discipline lens).
 */
export function usePhilProgramWorkspaceSticky(
  programWorkspaceProgramId: string | null | undefined,
  nonprofitId: string | null | undefined,
): Record<string, unknown> | null {
  const programSticky = useMemo(() => {
    const pid =
      typeof programWorkspaceProgramId === 'string' ? programWorkspaceProgramId.trim() : '';
    if (!pid || !nonprofitId) return null;
    return {
      kind: PROGRAM_WORKSPACE_SOURCE_KIND,
      programId: pid,
      nonprofitId,
      orgComparisonAllowed: true,
    };
  }, [programWorkspaceProgramId, nonprofitId]);

  return useStakeholderStickySourceContext(programSticky);
}
