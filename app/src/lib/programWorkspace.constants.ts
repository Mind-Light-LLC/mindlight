/** Tab id prefix for per-program workspace (child of Programs allowlist root). */
export const PROGRAM_WORKSPACE_TAB_PREFIX = 'programs:workspace:' as const;

/** Phil `sourceContext.kind` sentinel for biased program snapshots. */
export const PROGRAM_WORKSPACE_SOURCE_KIND = 'program_workspace' as const;

/** Session handshake for first Phil visit after program workspace creation / redirect. */
export const PROGRAM_WORKSPACE_BOOT_STORAGE_KEY = 'mindlight_program_workspace_boot' as const;

/** Session seed key linking a newly created campaign back to a program id. */
export const CAMPAIGN_LINKED_PROGRAM_SEED_KEY = 'mindlight_campaign_linked_program_seed';

export function buildProgramWorkspaceTabId(programId: string): string {
  return `${PROGRAM_WORKSPACE_TAB_PREFIX}${programId}`;
}

export function parseProgramIdFromWorkspaceTab(tabId: string): string | null {
  if (!tabId.startsWith(PROGRAM_WORKSPACE_TAB_PREFIX)) return null;
  const id = tabId.slice(PROGRAM_WORKSPACE_TAB_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}
