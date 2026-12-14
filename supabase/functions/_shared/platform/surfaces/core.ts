/**
 * Core and config-hidden surfaces (Edge / Deno runtime).
 *
 * Everything that is neither a work area with sub-tabs nor Settings: the two
 * landing surfaces, Verification, the Client Portal, the Mission Ledger, and
 * the surfaces that ship in the nav config but are switched off.
 *
 * HIDDEN SURFACES ARE RECORDED, NOT OMITTED. The workspace atlas achieved
 * "never point a user at a window that is not on their screen" by leaving
 * hidden tabs out entirely, which meant the omission had to be re-curated by
 * hand every time a tab flipped, and a reconnected tab (the Giving Map, 7/23)
 * could silently fail to come back. Here the same guarantee is `visible: false`
 * on a real record, so every user-facing projection filters on data and the
 * hidden surfaces stay internally describable.
 *
 * The MISSION LEDGER is not a dashboard window at all. It is the organization's
 * own account of who it is, edited through Phil, and `PHIL_FEATURE_ACCESS`
 * already keys it to edge actions rather than a nav tab. It is recorded here as
 * a non-navigable surface so its two writes have a home.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';

export const CORE_SURFACES: readonly PlatformSurface[] = [
  surface('home', {
    label: 'Home',
    line: 'Overview dashboard: the daily brief, entry points into the work windows, and the shared Phil chat column.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('phil', {
    label: 'Phil',
    line: 'The full Phil conversation workspace: this chat, recent conversations, and the organizational knowledge hub.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [
      // Writes a saved org skill recipe, which shapes future turns for
      // everyone in the workspace, so it is not `auto`.
      { action: 'skill_builder', level: 'confirm', executor: 'edge_action' },
      { action: 'stage_monitor_commit', level: 'confirm', executor: 'edge_action' },
      { action: 'retire_monitor_commit', level: 'confirm', executor: 'edge_action' },
      // Adds an approved widget card to a workspace board. Runs only after an
      // approver's click, and only where `phil.widget_create` is on.
      { action: 'stage_widget_create', level: 'confirm', executor: 'edge_action' },
    ],
  }),
  surface('verification', {
    label: 'Verification',
    line: "Verification workspace: the organization's verification status and the documents behind its public trust profile.",
    /**
     * A window again (founder direction 2026-08-24: verification must be
     * "visually in the workspace"; the claim flow ends with the org verifying
     * itself and this tab is the only self-verification surface). Reverses the
     * 2026-08-05 config-hide. All four flags moved together, per the restore
     * recipe the hide recorded: `isWindow: true` + `navigable: true` here, and
     * both `hidden` flags cleared in `phil/shell/navigation.ts`. Phil may
     * describe and route to it again; the two read tools never left.
     */
    visible: true,
    navigable: true,
    isWindow: true,
    read: 'full',
    // Phil never writes the Verification Score. Enforced by test.
    writes: [],
    gating: { orgAdminOnly: true },
  }),
  surface('client-portal', {
    label: 'Client Portal',
    line: 'Client portal: the surface for the people the organization serves.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('events', {
    label: 'Events',
    line: 'Events workspace: plan events, track RSVPs and attendees, and manage ticketing and event revenue. An event with a place also carries a pin on the Giving Map.',
    // Config-hidden from 2026-07-13, restored to the nav 2026-07-28 (founder
    // direction) alongside event pins on the workspace Giving Map. Flipping this
    // one flag is what brings the window back to Phil: the atlas, the workspace
    // guide and both navigate catalogs are projections of this record, which is
    // exactly the property the registry was built for.
    visible: true,
    navigable: true,
    read: 'full',
    writes: [{ action: 'event-create', level: 'approve', executor: 'assistant_action' }],
  }),

  // ── Not a dashboard window ─────────────────────────────────────────────
  surface('mission', {
    label: 'Mission Ledger',
    line: "The organization's own account of who it is: mission, pillars, aspirations, and voice. Edits are reversible and revision-tracked, and they reshape every downstream draft.",
    visible: true,
    navigable: false,
    // Real, writable, and not a window. Excluded from every window listing so
    // Phil can never tell someone to "open the Mission Ledger tab".
    isWindow: false,
    read: 'full',
    writes: [
      { action: 'mission_seed', level: 'confirm', executor: 'edge_action' },
      { action: 'mission_edit', level: 'confirm', executor: 'edge_action' },
    ],
  }),

  // ── Config-hidden: real records, filtered out of user-facing views ──────
  surface('volunteers', {
    label: 'Volunteers',
    line: 'Volunteer workspace: people, opportunities, shifts, and recorded value.',
    visible: false,
    navigable: true,
    read: 'full',
    // Group C (2026-08-24): listed here so the registry and the manifest agree.
    // The window is still config-hidden, so prompt text stays empty.
    writes: [
      { action: 'volunteer-opportunity-create', level: 'approve', executor: 'assistant_action' },
    ],
  }),
  surface('impact', {
    label: 'Impact',
    line: 'Impact workspace. Pre-launch: excluded from the navigate catalog so Phil cannot route anyone into a surface with no data behind it.',
    visible: false,
    navigable: false,
    read: 'none',
    writes: [],
  }),
  surface('trail', {
    label: 'Trail',
    line: 'Merged into Home; the id aliases to `home`.',
    visible: false,
    navigable: false,
    read: 'none',
    writes: [],
  }),
  surface('marketing', {
    label: 'Marketing',
    line: 'Marketing surface, mapped to the campaigns workflow.',
    visible: false,
    // The edge list offered this and the client catalog rejects it (no such
    // NAV_ITEMS id), so a staged navigation here was silently dropped.
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
  surface('platform-admin', {
    label: 'Admin HQ',
    line: 'Platform administration. Mind Light staff only, never an organization surface.',
    visible: false,
    navigable: true,
    read: 'none',
    writes: [],
    gating: { adminOnly: true },
  }),
];
