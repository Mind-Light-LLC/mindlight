import { useMemo } from 'react';

import {
  isProgramSurfacesEnabled,
  parseProgramSurfaceFromWorkspaceConfig,
  type ProgramSurfaceV1,
} from '@/lib/programSurfaceV1';

export type UseProgramSurfaceResult = {
  enabled: boolean;
  surface: ProgramSurfaceV1 | null;
  issues: string[];
  droppedModuleTypes: string[];
};

export function useProgramSurface(
  workspaceConfig: Record<string, unknown> | null | undefined,
): UseProgramSurfaceResult {
  return useMemo(() => {
    if (!isProgramSurfacesEnabled()) {
      return { enabled: false, surface: null, issues: [], droppedModuleTypes: [] };
    }
    const parsed = parseProgramSurfaceFromWorkspaceConfig(workspaceConfig ?? null);
    return {
      enabled: true,
      surface: parsed.surface,
      issues: parsed.issues,
      droppedModuleTypes: parsed.droppedModuleTypes,
    };
  }, [workspaceConfig]);
}
