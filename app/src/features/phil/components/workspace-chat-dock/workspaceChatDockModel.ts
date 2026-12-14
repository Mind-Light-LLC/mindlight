import { PROGRAM_WORKSPACE_TAB_PREFIX } from '@lib/programWorkspace.constants';

/**
 * Workspace chat dock model — which dashboard windows mirror the live Phil
 * chat column (the same hoisted `PhilStateProvider` thread the Home embed and
 * the Phil tab share; one transcript, no fork).
 *
 * Replaces the retired `WorkspacePhilRail` hand-off card (founder direction
 * 2026-07-13): work windows now host the real conversation, tinted with the
 * window's nav accent, instead of a "workspace assistant" card that bounced
 * every prompt to the Phil tab.
 */

/**
 * Windows that render the shell-owned chat dock. Deliberately excluded:
 * `home` (HomeView embeds the same dock in its own resizable split), `phil`
 * (it IS the full conversation), `team` (has its own communication surfaces),
 * and `settings`/`platform-admin` (not work surfaces). Events and volunteers
 * left the workspace nav on the same date. Tab ids can carry suffixes
 * (`grants:<id>`); membership is tested on the ROOT segment.
 */
export const WORKSPACE_CHAT_DOCK_TAB_IDS = [
  'grants',
  'donors',
  'programs',
  'financials',
  // 'verification' removed 2026-08-05: the tab is config-hidden.
] as const;

const WORKSPACE_CHAT_DOCK_TAB_SET: ReadonlySet<string> = new Set(WORKSPACE_CHAT_DOCK_TAB_IDS);

/** `grants:abc` → `grants`, `programs:workspace:1` → `programs`, `home` → `home`. */
export function rootWorkspaceTabId(tabId: string | null | undefined): string {
  if (!tabId) return '';
  return tabId.split(':')[0] ?? '';
}

/**
 * True when this window mirrors the chat dock. Program Workspace tabs
 * (`programs:workspace:<id>`) are excluded even though their root is
 * `programs`: that surface embeds its own `PhilView` sub-tab, and two live
 * chat mounts must never coexist (the state provider is shared).
 */
export function isWorkspaceChatDockTab(tabId: string | null | undefined): boolean {
  if (!tabId) return false;
  if (tabId.startsWith(PROGRAM_WORKSPACE_TAB_PREFIX)) return false;
  return WORKSPACE_CHAT_DOCK_TAB_SET.has(rootWorkspaceTabId(tabId));
}

/** Human label for the dock's window chip ("Grants", "Finance", …). */
const WORKSPACE_CHAT_DOCK_LABEL_BY_TAB: Record<string, string> = {
  home: 'Home',
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  financials: 'Finance',
  verification: 'Verification',
};

/** Label for the dock chip; falls back to a titleized root id. */
export function workspaceChatDockLabelForTab(tabId: string | null | undefined): string {
  const root = rootWorkspaceTabId(tabId);
  if (WORKSPACE_CHAT_DOCK_LABEL_BY_TAB[root]) return WORKSPACE_CHAT_DOCK_LABEL_BY_TAB[root];
  if (!root) return 'Workspace';
  return root.charAt(0).toUpperCase() + root.slice(1);
}

/**
 * A record id, as every addressable record in this product actually stores it.
 * Verified against production 2026-09-04: `nonprofit_grant_applications.id`,
 * `nonprofit_programs.id`, `financial_transactions.id` and `phil_work_items.id`
 * are all `uuid`. A sub-tab id never has this shape, which is what makes the
 * two address forms separable at all.
 */
const RECORD_ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The open record's id when the tab id names one (`grants:<uuid>` -> `<uuid>`),
 * else null. Deeper shapes (`programs:workspace:<id>`) are surface routes, not
 * record ids, and the dock never mounts on them anyway. Pure; feeds the
 * host-workspace context's `entityId` (the Edge re-sanitizes it as an opaque
 * pointer).
 *
 * SHAPE, not arity, decides. This used to return segment two of any
 * two-segment id, which was correct while `<tab>:<x>` meant a record and
 * nothing else. D1.5b (2026-09-02) gave every workspace a sub-tab in exactly
 * that form, so from that day `donors:segments` reported record id "segments"
 * and the Edge prompt told the model a specific record was open and to resolve
 * "this one" against it. The model then spent a read tool on a record that does
 * not exist, and the whole point of entity deixis is that "this one" resolves.
 *
 * Grants had the identical collision (`grants:library` parsed as application
 * "library") and fixed it on 2026-09-02 by excluding the lens vocabulary BY
 * NAME in `parseSelectionFromTab`. That fix never reached here, because the two
 * parsers read the same address form in different files. Matching the id shape
 * needs no vocabulary to stay in sync with, and it fails in the safe direction:
 * an unrecognized segment claims NO open record rather than inventing one.
 */
export function workspaceTabEntityId(tabId: string | null | undefined): string | null {
  if (!tabId) return null;
  const segments = tabId.split(':');
  if (segments.length !== 2) return null;
  const entity = (segments[1] ?? '').trim();
  return RECORD_ID_SHAPE.test(entity) ? entity : null;
}
