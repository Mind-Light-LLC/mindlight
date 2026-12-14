export const STORE_COPY = {
  intro:
    'Start from a workspace Mind Light or another nonprofit built. You get its cards and lists, never their data.',
  searchLabel: 'Search workspaces',
  groupMindLight: 'Made by Mind Light',
  groupShared: 'Shared by nonprofits',
  byOrg: (orgName: string) => `by ${orgName}`,
  rowVerified: 'Verified',
  rowReviewed: 'Reviewed',
  rowUsedBy: (count: number) => `Used by ${count}`,
  previewMadeByMindLight: 'Made by Mind Light',
  previewSharedBy: (orgName: string, city: string) => `Shared by ${orgName}, ${city}`,
  previewVerified: 'Verified nonprofit',
  whatYouGet: 'What you get',
  listsHeading: 'Lists it creates',
  newListChip: 'New list',
  yourRecordChip: (recordLabel: string) => `Your ${recordLabel}`,
  structureOnlyMindLight: 'Structure only. Nothing from any nonprofit is included.',
  structureOnlyNonprofit: (orgName: string, firstListTitle?: string | null) => {
    const things = firstListTitle?.trim().toLowerCase();
    return things
      ? `Structure only. No ${things}, names, notes, or numbers from ${orgName} are shared.`
      : `Structure only. No names, notes, or numbers from ${orgName} are shared.`;
  },
  previewCards: 'Preview cards',
  hideCardPreview: 'Hide card preview',
  useThisWorkspace: 'Use this workspace',
  loadingLabel: 'Loading workspaces',
  noSearchMatch: (query: string) => `No workspaces match "${query}".`,
  clearSearch: 'Clear search',
  sharedEmpty: 'Nothing shared yet. Workspaces other nonprofits share will show up here.',
  paneError: 'Workspace Store could not load. Nothing was changed.',
  sharedError: 'Shared workspaces could not load. Nothing was changed.',
  retry: 'Try again',
  truncated: 'Showing the first 200 shared workspaces.',
  nothingSelected: 'Pick a workspace to see what you get.',
  restrictedTitle: 'Shared workspaces are off for staff.',
  restrictedBody:
    'Your organization has turned off shared workspaces for staff. Ask an admin to turn them on in Settings.',
  cannotBuild: (packName: string, requirement: string) =>
    `${packName} needs ${requirement}, which your organization does not have yet.`,
  srResultsCount: (count: number) =>
    count === 0
      ? 'No workspaces shown'
      : count === 1
        ? '1 workspace shown'
        : `${count} workspaces shown`,
  srShowingPack: (packName: string) => `Showing ${packName}`,
  previewAriaLabel: (packName: string) => `Preview of ${packName}`,
} as const;
