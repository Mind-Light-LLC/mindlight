/* eslint-disable no-restricted-syntax -- Every body here MUST be lazy, and not for
   the usual code-splitting reason. features/financials/tabs/OverviewTab and
   grants/workspace-v2 both import back into @components/dashboard, so a registry
   that imported the feature barrels statically would close that loop and
   recreate the TDZ import cycle that blanked every page in production on
   2026-08-03. React.lazy defers the edge to render time and breaks it. Same
   file-level exception, and the same shape of reason, as
   src/app/routes/homeMapWorkRoutes.tsx. A test in workspaceDescriptors.test.ts
   asserts every entry is still lazy, so this cannot silently regress. */
import { lazy } from 'react';

import type { WorkspaceDescriptor } from './workspaceDescriptors';

/**
 * Every workspace, declared once.
 *
 * Adding a workspace is now an entry here plus a body that reads
 * `useWorkspaceData()`. No switch arm, no error-boundary wiring, no prop list.
 *
 * EVERY BODY IS LAZY, AND THAT IS A CORRECTNESS REQUIREMENT RATHER THAN A
 * PERFORMANCE ONE. `features/financials/tabs/OverviewTab` and
 * `grants/workspace-v2` import back into `@components/dashboard`; a static
 * import here would close that loop and recreate the cycle that blanked
 * production on 2026-08-03. See the header of `workspaceDescriptors.ts`.
 */
/**
 * The event detail view, lazy like every body. Until 2026-09-02 the dashboard
 * entry (NonprofitDashboardV2) imported EventManager STATICALLY from the
 * events barrel and threaded it down as a shell prop, which made the events
 * body's own lazy import above ineffective: the build warned
 * INEFFECTIVE_DYNAMIC_IMPORT and the whole Events feature rode the eager
 * path on every dashboard load (docs/engineering/DASHBOARD_PERF_BASELINE.md).
 * Owning it here keeps the registry the only place that imports a body.
 */
const loadSecondaryRegistryViews = () => import('./fourRoomsRegistryViews');

const LazyEventManager = lazy(() =>
  loadSecondaryRegistryViews().then((m) => ({ default: m.EventManager })),
);

/**
 * Phil's connect host, lazy. DashboardFrame mounts it once for the whole
 * workspace so Phil can open a connect flow from any screen, and until
 * 2026-09-02 it imported the host statically from the Finance barrel, which
 * put the 469 KB Finance chunk on every dashboard load. The host renders
 * nothing until a flow needs a modal, so loading it after first paint costs
 * nothing visible; the event it listens for is raised by a Phil turn, which
 * cannot happen before this chunk has arrived.
 */
export const LazyPhilConnectHost = lazy(() =>
  import('@features/financials').then((m) => ({ default: m.PhilConnectHost })),
);

/**
 * The Settings pop-up, lazy for the same two reasons as every body here: the
 * settings barrel imports panels that import back into the dashboard, and the
 * pop-up's chunk (every panel) has no business on first paint. The shell mounts
 * it the first time someone opens Settings. The `settings` entry below stays as
 * the page fallback for the same view.
 */
export const LazySettingsDialog = lazy(() =>
  import('@features/settings').then((m) => ({ default: m.SettingsDialog })),
);

/**
 * EVERY entry passes the full dashboard tab id as `routeTabId` (DR-010, cell
 * D1.5b). A `<workspace>:<subTab>` address is what Phil's `navigate_user`
 * stages and what a boot deep link produces, and until 2026-09-02 only
 * Financials and Grants received it: `team:directory`, `donors:segments` and
 * `events:calendar` all resolved to the right body and then opened on that
 * body's default tab, because nothing handed the address in. Each body reads
 * it through `useWorkspaceSubTabNavModel`, which keeps the active sub-tab in
 * `?tab=` from then on. A body with one leaf (Verification) ignores it, which
 * costs nothing and keeps the registry uniform, so
 * `workspaceRegistry.navigable.test.ts` can hold every Phil target to it.
 */
const routeTabParams = (tabId: string) => ({ routeTabId: tabId });

export const WORKSPACE_REGISTRY: readonly WorkspaceDescriptor[] = [
  {
    id: 'home',
    boundary: 'Home',
    retryable: true,
    body: lazy(() => import('@features/home').then((m) => ({ default: m.HomeView }))),
    params: routeTabParams,
    shellProps: (shell) => ({ setActiveTab: shell.setActiveTab }),
  },
  {
    // The signed-in home (`DEFAULT_DASHBOARD_TAB`, 2026-10-04). PhilView is the
    // whole page here: `phil` is a full-bleed tab in DashboardContentSurface
    // and SceneChrome hides the island capsule on it, so the conversation is
    // the page rather than a dock floating over another workspace. PhilTabBody
    // renders PhilView for every address but `phil:overview`, the Phil page,
    // which stays dark behind `phil.manage_page` (founder decision 2026-11-13).
    id: 'phil',
    boundary: 'Phil AI',
    body: lazy(() => loadSecondaryRegistryViews().then((m) => ({ default: m.PhilTabBody }))),
    params: routeTabParams,
  },
  {
    id: 'grants',
    boundary: 'Grants',
    body: lazy(() => import('@features/grants').then((m) => ({ default: m.GrantsView }))),
    // The FULL tab string: the v2 router hydrates its application selection
    // from `grants:<applicationId>` and its lens from `grants:<lens>`.
    params: routeTabParams,
  },
  {
    id: 'settings',
    boundary: 'Settings',
    body: lazy(() => import('@features/settings').then((m) => ({ default: m.SettingsView }))),
    params: (tabId) => {
      const sub = tabId.startsWith('settings:') ? tabId.slice('settings:'.length) : '';
      return { ...routeTabParams(tabId), initialPanel: sub.length > 0 ? sub : undefined };
    },
  },
  {
    id: 'programs',
    boundary: 'Programs',
    body: lazy(() => import('@features/programs').then((m) => ({ default: m.ProgramsView }))),
    params: routeTabParams,
  },
  {
    id: 'campaigns',
    boundary: 'Campaigns',
    body: lazy(() => import('@features/campaigns').then((m) => ({ default: m.CampaignsView }))),
    params: routeTabParams,
    shellProps: (shell) => ({ setActiveTab: shell.setActiveTab }),
  },
  {
    id: 'donors',
    boundary: 'Donors',
    retryable: true,
    body: lazy(() => import('@features/donors').then((m) => ({ default: m.DonorsView }))),
    params: routeTabParams,
    shellProps: (shell) => ({ setDashboardTab: shell.setActiveTab }),
  },
  {
    id: 'financials',
    boundary: 'Financial Management',
    retryable: true,
    body: lazy(() => import('@features/financials').then((m) => ({ default: m.FinancialsView }))),
    // Wave H: Phil navigate targets `financials:spending:inbox` (etc.). The
    // full id carries the Spending pill as its third segment.
    params: routeTabParams,
    shellProps: (shell) => ({ setDashboardTab: shell.setActiveTab }),
  },
  {
    id: 'events',
    boundary: 'Events',
    retryable: true,
    body: lazy(() => loadSecondaryRegistryViews().then((m) => ({ default: m.EventsView }))),
    params: routeTabParams,
    // The one workspace still genuinely coupled to shell state. Everything here
    // is orchestration (which event is open, the lazily supplied EventManager
    // module and what it forwards), never workspace data.
    shellProps: (shell) => ({
      onSelectEvent: shell.setSelectedEventId,
      selectedEventId: shell.selectedEventId,
      EventManager: LazyEventManager,
      setSelectedEventId: shell.setSelectedEventId,
      navigate: shell.navigate,
      donations: shell.donations,
      handleEventPhotoUpload: shell.handleEventPhotoUpload,
    }),
  },
  {
    id: 'team',
    boundary: 'Team Hub',
    retryable: true,
    body: lazy(() => import('@features/team').then((m) => ({ default: m.TeamView }))),
    params: routeTabParams,
  },
  {
    // Team Chat, its own workspace since 2026-11-16 (founder direction). The
    // body lives in the team feature because the chat code does, and it rides
    // the same lazy barrel import as TeamView, so it adds no chunk of its own.
    id: 'team-chat',
    boundary: 'Team Chat',
    retryable: true,
    body: lazy(() => import('@features/team').then((m) => ({ default: m.TeamChatView }))),
    params: routeTabParams,
  },
  // 'volunteers' has no descriptor: the id aliases to `team` (WORKSPACE_ALIASES),
  // whose TeamView owns the Volunteers group since 2026-08-12.
  {
    id: 'discovery-map',
    boundary: 'Discovery Map',
    body: lazy(() =>
      import('@features/map').then((m) => ({ default: m.DiscoveryMapWorkspaceView })),
    ),
    params: routeTabParams,
  },
  {
    id: 'verification',
    boundary: 'Compliance',
    body: lazy(() =>
      import('@features/verification').then((m) => ({ default: m.VerificationView })),
    ),
    params: routeTabParams,
  },
  {
    id: 'client-portal',
    boundary: 'Client Portal',
    body: lazy(() => loadSecondaryRegistryViews().then((m) => ({ default: m.VideoProjectsView }))),
    params: routeTabParams,
  },
  {
    id: 'platform-admin',
    boundary: 'Admin HQ',
    body: lazy(() => loadSecondaryRegistryViews().then((m) => ({ default: m.PlatformAdminView }))),
    params: routeTabParams,
  },
];

const BY_ID = new Map(WORKSPACE_REGISTRY.map((d) => [d.id, d]));

/** The descriptor for a resolved workspace id, or undefined for an unknown tab. */
export function getWorkspaceDescriptor(id: string) {
  return BY_ID.get(id);
}
