import type { ProfileLike } from '@lib/auth/personaNavigation';

/**
 * The client-side read of the edge workspace-access snapshot's membership list.
 *
 * The snapshot used to answer with one nonprofit. Everything downstream (the
 * dashboard route guard, the context switcher, the post-invite landing) treated
 * that one as the whole truth, so a user who was an admin on two nonprofits
 * could only ever reach the older one. This module is the single place that
 * turns the snapshot into "every workspace you can open".
 */
export type WorkspaceNonprofitEntry = {
  nonprofitId: string;
  /** Null when the name read failed; render a generic label, never hide the org. */
  name: string | null;
  role: string | null;
  /**
   * The person's job title in this workspace (`nonprofit_admins.title`, else
   * `nonprofit_team.job_title`). Absent when the snapshot carries none.
   */
  title?: string;
};

type RawMembership = {
  nonprofitId?: unknown;
  nonprofitName?: unknown;
  role?: unknown;
  title?: unknown;
};

/**
 * Every nonprofit workspace this identity can open, in snapshot order (the
 * first entry is the snapshot's default). Falls back to the single
 * `workspaceAccess.nonprofitId` / `profile.nonprofit_id` pair so a client
 * talking to an edge deploy that predates `memberships` still shows one org
 * rather than none.
 */
export function listWorkspaceNonprofits(profile: ProfileLike): WorkspaceNonprofitEntry[] {
  const access = profile?.workspaceAccess ?? null;
  const raw = (access as { memberships?: unknown } | null)?.memberships;

  const entries: WorkspaceNonprofitEntry[] = [];
  const seen = new Set<string>();

  if (Array.isArray(raw)) {
    for (const item of raw as RawMembership[]) {
      const id = typeof item?.nonprofitId === 'string' ? item.nonprofitId.trim() : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const entry: WorkspaceNonprofitEntry = {
        nonprofitId: id,
        name: typeof item?.nonprofitName === 'string' ? item.nonprofitName : null,
        role: typeof item?.role === 'string' ? item.role : null,
      };
      const title = typeof item?.title === 'string' ? item.title.trim() : '';
      if (title) entry.title = title;
      entries.push(entry);
    }
  }

  if (entries.length > 0) return entries;

  const fallbackId =
    (typeof access?.nonprofitId === 'string' ? access.nonprofitId.trim() : '') ||
    (typeof profile?.nonprofit_id === 'string' ? profile.nonprofit_id.trim() : '');
  if (!fallbackId) return entries;

  const fallbackName = (access as { nonprofitName?: unknown } | null)?.nonprofitName;
  entries.push({
    nonprofitId: fallbackId,
    name: typeof fallbackName === 'string' ? fallbackName : null,
    role: null,
  });
  return entries;
}

/** True when the identity can open more than one nonprofit workspace. */
export function hasMultipleWorkspaces(profile: ProfileLike): boolean {
  return listWorkspaceNonprofits(profile).length > 1;
}

/** Compares a title with a seat: case, spacing, `_` and `-` do not matter. */
const sameWords = (a: string, b: string): boolean => {
  const words = (value: string) =>
    value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words(a) === words(b);
};

/**
 * The line under a person's name in the account menu: their job title, then
 * their seat in the workspace in sentence case (`board_member` reads
 * `Board member`, as the team tab writes it), for example
 * `Executive Director · Admin`. Either half stands alone when the other is
 * missing, a seat that only repeats the title is dropped, and null means the
 * snapshot knows neither, so the caller shows something else.
 */
export function workspaceRoleLine(
  entry: WorkspaceNonprofitEntry | null | undefined,
): string | null {
  if (!entry) return null;
  const title = entry.title?.trim() ?? '';
  const seatWords = (entry.role ?? '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
  const seat = seatWords ? seatWords.charAt(0).toUpperCase() + seatWords.slice(1) : '';
  if (title && seat && sameWords(title, seat)) return title;
  const parts = [title, seat].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
