/**
 * Per-org sessionStorage keys and tolerant parsers for the Phil conversations
 * context.
 *
 * Split out of PhilConversationsContext.tsx, which stood 23 effective lines over
 * the 400 hard cap and so failed `modularity:gate` on plain `main`, blocking
 * every commit in the repo through the pre-commit hook. These five functions are
 * the natural seam: pure, React-free, and independently testable.
 *
 * Both parsers are deliberately total. They read user-writable sessionStorage,
 * so a value that is absent, truncated, or of the wrong shape is an expected
 * input rather than an error, and returning empty keeps the sidebar mounted
 * instead of taking the workspace down with it.
 */

export const defaultWorkspaceStorageKey = (orgId: string | null | undefined) =>
  orgId ? `phil_sidebar_default_workspace_${orgId}` : null;

export const workspaceFoldersStorageKey = (orgId: string | null | undefined) =>
  orgId ? `phil_sidebar_workspace_folders_${orgId}` : null;

export const conversationLastSeenStorageKey = (orgId: string | null | undefined) =>
  orgId ? `phil_conv_last_seen_updated_${orgId}` : null;

/** Conversation id -> ISO timestamp the user last acknowledged. Drops any other shape. */
export const parseLastSeenMap = (raw: string | null): Record<string, string> => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
      if (typeof k === 'string' && typeof v === 'string' && v.trim()) out[k] = v;
    });
    return out;
  } catch {
    return {};
  }
};

/**
 * User-defined empty folder names. 'General' is filtered out because it is the
 * implicit bucket for unlabelled threads, and storing it would render a folder
 * that already exists by default.
 */
export const parseFolderList = (raw: string | null): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== 'General');
  } catch {
    return [];
  }
};
