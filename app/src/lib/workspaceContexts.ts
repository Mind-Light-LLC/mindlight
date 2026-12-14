import {
  hasDashboardWorkspace,
  resolveDashboardUrlFromProfile,
  type ProfileLike,
} from '@lib/auth/personaNavigation';
import { dashboardPathFor } from '@lib/dashboardPathFor';
import { listWorkspaceNonprofits, type WorkspaceNonprofitEntry } from '@lib/workspaceMemberships';

/**
 * Workspace context entries for the shared context switcher. A context is a
 * hat one signed-in identity can wear (personal giving, a nonprofit
 * workspace, later a funder org). Entries are listed in build order, never
 * scored or weighted.
 */
export type WorkspaceContextEntry = {
  id: string;
  kind: 'personal-giving' | 'nonprofit';
  label: string;
  href: string;
  /** 1-2 chars for the initials avatar. */
  initials: string;
};

/** 1-2 uppercase chars from the first words of a label; never empty. */
export function initialsFromLabel(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0].charAt(0);
  const second = words.length > 1 ? words[1].charAt(0) : '';
  const initials = `${first}${second}`.toUpperCase();
  return initials || '?';
}

/** The workspace nonprofit id when the profile has dashboard access, else null. */
export function resolveWorkspaceNonprofitId(profile: ProfileLike): string | null {
  if (!hasDashboardWorkspace(profile)) return null;
  return profile?.workspaceAccess?.nonprofitId ?? profile?.nonprofit_id ?? null;
}

export function buildWorkspaceContextEntries(input: {
  hasDonorContext: boolean;
  profile: ProfileLike;
  nonprofitName: string | null;
}): WorkspaceContextEntry[] {
  const entries: WorkspaceContextEntry[] = [];

  if (input.hasDonorContext) {
    entries.push({
      id: 'personal-giving',
      kind: 'personal-giving',
      label: 'Personal giving',
      href: '/giving',
      initials: initialsFromLabel('Personal giving'),
    });
  }

  const primaryId = resolveWorkspaceNonprofitId(input.profile);
  if (!primaryId) return entries;

  // Every workspace, not just the snapshot's default: an identity that serves
  // two nonprofits needs both listed or the second is unreachable.
  const workspaces: WorkspaceNonprofitEntry[] = listWorkspaceNonprofits(input.profile);
  const listed =
    workspaces.length > 0 ? workspaces : [{ nonprofitId: primaryId, name: null, role: null }];

  for (const workspace of listed) {
    // The caller's fetched name is authoritative for the default workspace
    // (it is the one it looked up); the snapshot supplies the others.
    const resolvedName =
      workspace.nonprofitId === primaryId
        ? (input.nonprofitName ?? workspace.name)
        : workspace.name;
    const label = resolvedName ?? 'Your organization';
    entries.push({
      id: `nonprofit:${workspace.nonprofitId}`,
      kind: 'nonprofit',
      label,
      href:
        workspace.nonprofitId === primaryId
          ? resolveDashboardUrlFromProfile(input.profile)
          : dashboardPathFor(workspace),
      initials: initialsFromLabel(label),
    });
  }

  return entries;
}
