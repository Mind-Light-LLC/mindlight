/**
 * Programs and Campaigns surfaces (Edge / Deno runtime).
 *
 * Programs has two levels below the tab, and only one of them is addressable:
 * the directory sub-tabs (`programs:directory`, ...) mirror
 * `programs-view/constants.ts`, while a single program's own workspace is
 * addressed by id (`programs:<programId>`), so its inner tabs are recorded
 * under the synthetic `programs:program:` prefix with `navigable: false`, the
 * same treatment grant application stages get.
 *
 * Campaigns carries the governed `campaign-create` write (`approve` +
 * `assistant_action`). Flipped from `none` on 2026-08-06 with the client-bridge
 * write capabilities: the ACTION_HANDLERS path already worked, so Phil can stage
 * a draft and the approval card can execute it.
 *
 * `case-builder`, `quiet-phase` and `timeline` are in
 * `WORKSPACE_DEFERRED_SUB_TABS`, so they are `visible: false`.
 */

import { surface, type PlatformSurface } from '../surfaceTypes.ts';

export const PROGRAM_SURFACES: readonly PlatformSurface[] = [
  surface('programs', {
    label: 'Programs',
    line: 'Program list and per-program workspaces: each program page carries its own operational tools (inventory, volunteer shifts, field sites, KPIs, quick links).',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
    gating: { freeLimited: true },
  }),
  surface('programs:directory', {
    label: 'Workspaces',
    line: 'Every program in the organization, each opening into its own workspace.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [{ action: 'program-create', level: 'approve', executor: 'assistant_action' }],
  }),
  surface('programs:templates', {
    label: 'Templates',
    line: 'Reusable program templates.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  surface('programs:campaigns', {
    label: 'Campaigns',
    line: 'Fundraising campaigns tied to programs.',
    visible: true,
    navigable: true,
    read: 'full',
    writes: [],
  }),
  /**
   * Outcomes and Budgets left the Programs bar on 2026-08-04: each was an
   * org-level accordion over every program, and both now live inside the
   * program they describe (the spine editor). The facts stay readable and
   * describable, but there is no tab to open, so neither is a destination.
   * Until 2026-09-02 both still read `navigable: true`, and Phil could stage
   * `programs:outcomes` for a window that had not existed for a month; the
   * body clamped it onto Workspaces. `workspaceRegistry.navigable.test.ts`
   * now fails on a target the body cannot honor.
   */
  surface('programs:outcomes', {
    label: 'Outcomes & KPIs',
    line: 'The measured results a program reports.',
    visible: false,
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('programs:budgets', {
    label: 'Budget Allocation',
    line: 'How budget is allocated across programs.',
    visible: false,
    navigable: false,
    read: 'full',
    writes: [],
  }),
  surface('programs:enrolled', {
    label: 'Enrolled',
    line: 'The people a program serves.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [],
  }),
  surface('programs:import', {
    label: 'Import',
    line: 'Bring beneficiary records into a program.',
    visible: true,
    navigable: true,
    read: 'scoped',
    writes: [],
  }),

  // ── One program's own workspace (describable, not addressable) ─────────
  surface('programs:program:artifacts', {
    label: 'Artifacts',
    line: 'The documents and deliverables a program produces, and their approval and publication state.',
    visible: true,
    navigable: false,
    read: 'full',
    writes: [
      { action: 'program-artifact-approve', level: 'confirm', executor: 'assistant_action' },
      { action: 'program-artifact-publish', level: 'confirm', executor: 'assistant_action' },
    ],
  }),
  surface('programs:program:spine', {
    label: 'Spine',
    line: "The program's operating structure: what it does, for whom, and how it is measured.",
    visible: true,
    navigable: false,
    read: 'full',
    writes: [],
  }),
];

export const CAMPAIGN_SURFACES: readonly PlatformSurface[] = [
  surface('campaigns', {
    label: 'Campaigns',
    line: 'Fundraising campaigns: create and manage campaigns and their public visibility.',
    /**
     * The Fundraising pill is config-hidden pre-launch (Home convergence), and
     * founder-confirmed 2026-08-18 to stay that way: Fundraising IS this tab.
     * So this stops being a destination while the campaign FACTS stay readable,
     * exactly the shape `verification` uses in `core.ts`.
     *
     * Until 2026-08-18 this read `navigable: true` while `WORKSPACE_NAV_PILLS`
     * hid the pill, so `navigate_user` was handed `campaigns` and
     * `campaigns:overview` as stageable targets for a window that is not on
     * anyone's screen. That is the precise failure the registry-derived catalog
     * exists to prevent, and it survived because `workspaceAtlasParity` reads
     * `NAV_ITEMS`, where the campaigns row carried no `hidden` flag at all. Both
     * nav lists now agree, and a new parity test holds them to it.
     *
     * To restore: `navigable: true`, `isWindow: true`, clear `hidden` on the
     * campaigns rows in BOTH `WORKSPACE_NAV_PILLS` and `WORKSPACE_NAV_ITEMS`,
     * then `npm run phil:manifest`.
     */
    visible: true,
    navigable: false,
    isWindow: false,
    read: 'full',
    writes: [{ action: 'campaign-create', level: 'approve', executor: 'assistant_action' }],
  }),
  surface('campaigns:overview', {
    label: 'Overview',
    line: 'Campaigns in flight and how each is tracking.',
    /** Section of a window that is not on screen. See the parent surface above. */
    visible: true,
    navigable: false,
    isWindow: false,
    read: 'full',
    writes: [],
  }),
  surface('campaigns:case-builder', {
    label: 'Case Builder',
    line: 'The case for support behind a campaign.',
    visible: false,
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
  surface('campaigns:quiet-phase', {
    label: 'Quiet Phase',
    line: 'Early-stage campaign work before public launch.',
    visible: false,
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
  surface('campaigns:timeline', {
    label: 'Timeline',
    line: 'Campaign milestones over time.',
    visible: false,
    navigable: false,
    read: 'scoped',
    writes: [],
  }),
];
