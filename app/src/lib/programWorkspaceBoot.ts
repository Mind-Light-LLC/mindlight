import { PROGRAM_WORKSPACE_BOOT_STORAGE_KEY } from './programWorkspace.constants';

export type ProgramWorkspaceBootTab =
  'overview' | 'spine' | 'artifacts' | 'campaigns' | 'activity' | 'sources';

export type ProgramWorkspaceBootPayload = {
  programId: string;
  philSetup?: boolean;
  tab?: ProgramWorkspaceBootTab;
  artifactId?: string;
  ts?: number;
};

const VALID_TABS = new Set<string>([
  'overview',
  'spine',
  'artifacts',
  'campaigns',
  'activity',
  'sources',
]);

export function writeProgramWorkspaceBoot(payload: ProgramWorkspaceBootPayload): void {
  try {
    sessionStorage.setItem(
      PROGRAM_WORKSPACE_BOOT_STORAGE_KEY,
      JSON.stringify({ ...payload, ts: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}

export function peekProgramWorkspaceBoot(programId: string): ProgramWorkspaceBootPayload | null {
  const trimmed = programId.trim();
  if (!trimmed) return null;
  try {
    const raw = sessionStorage.getItem(PROGRAM_WORKSPACE_BOOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProgramWorkspaceBootPayload;
    if (parsed?.programId !== trimmed) return null;
    if (parsed.tab && !VALID_TABS.has(parsed.tab)) {
      return { ...parsed, tab: undefined };
    }
    return parsed;
  } catch {
    return null;
  }
}

export function consumeProgramWorkspaceBoot(programId: string): ProgramWorkspaceBootPayload | null {
  const payload = peekProgramWorkspaceBoot(programId);
  if (!payload) return null;
  try {
    sessionStorage.removeItem(PROGRAM_WORKSPACE_BOOT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return payload;
}

/** @deprecated Use consumeProgramWorkspaceBoot */
export function consumePhilProgramWorkspaceBootstrap(programId: string): boolean {
  const boot = consumeProgramWorkspaceBoot(programId);
  return boot?.philSetup === true;
}
