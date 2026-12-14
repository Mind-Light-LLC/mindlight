/**
 * Per-program workspace views.
 *
 * The workspace renders FIVE sections (Today · Cases · Field · Record · Finances).
 * Legacy tab ids remain valid members of `ProgramWorkspaceTabId` because they
 * are storage/deep-link keys: boot payloads, Phil citation jumps, and durable
 * per-program state all carry them. `viewForProgramWorkspaceTab` maps any
 * stored id to the section that now owns that content.
 */
export type ProgramWorkspaceViewId = 'canvas' | 'cases' | 'field' | 'records' | 'finances';

export type ProgramWorkspaceTabId =
  | ProgramWorkspaceViewId
  | 'campaigns'
  | 'home'
  | 'overview'
  | 'spine'
  | 'artifacts'
  | 'activity'
  | 'sources';

export type ProgramWorkspaceViewDef = {
  id: ProgramWorkspaceViewId;
  label: string;
};

export const PROGRAM_WORKSPACE_VIEWS: ProgramWorkspaceViewDef[] = [
  { id: 'canvas', label: 'Today' },
  { id: 'cases', label: 'Cases' },
  { id: 'field', label: 'Field' },
  { id: 'records', label: 'Record' },
  { id: 'finances', label: 'Finances' },
];

const VIEW_FOR_TAB: Record<ProgramWorkspaceTabId, ProgramWorkspaceViewId> = {
  canvas: 'canvas',
  cases: 'cases',
  field: 'field',
  records: 'records',
  finances: 'finances',
  home: 'canvas',
  overview: 'canvas',
  // The spec lives on Record. Saved spine links follow it there.
  spine: 'records',
  artifacts: 'records',
  activity: 'records',
  sources: 'records',
  // Campaigns Funding This Program sits alongside Program Finances on the Finances section.
  campaigns: 'finances',
};

export function viewForProgramWorkspaceTab(tab: ProgramWorkspaceTabId): ProgramWorkspaceViewId {
  return VIEW_FOR_TAB[tab];
}

/**
 * Section ids in document order, and their DOM ids.
 *
 * All five sections are mounted on one page and the section bar scrolls between
 * them. These ids match the view ids above, so `VIEW_FOR_TAB` resolves every
 * stored deep link (boot payloads, Phil citation jumps, durable per-program
 * state) to a scroll target.
 *
 * Renaming one of these breaks saved deep links, so treat them as storage keys.
 */
export const PROGRAM_WORKSPACE_SECTION_ORDER: readonly ProgramWorkspaceViewId[] = [
  'canvas',
  'cases',
  'field',
  'records',
  'finances',
] as const;

export const SECTION_DOM_ID: Record<ProgramWorkspaceViewId, string> = {
  canvas: 'program-section-canvas',
  cases: 'program-section-cases',
  field: 'program-section-field',
  records: 'program-section-records',
  finances: 'program-section-finances',
};
