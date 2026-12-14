/**
 * @module features/events
 */
export { default as EventsView } from './EventsView';
/**
 * The event DETAIL view. Exported here because the dashboard shell threads it
 * into `EventsView` as a module prop; it lived at
 * `@components/dashboard/EventManager` until 2026-08-25, which put a workspace
 * surface outside every design-gate root.
 */
export { EventManager } from './event-manager/EventManager';
/**
 * The sub-tab catalog, exported so `workspaceRegistry.navigable.test.ts` can
 * hold every `events:<subTab>` Phil target to a tab this body renders.
 */
export { EVENT_TAB_GROUPS } from './eventsTabGroups';
export { OverviewSubsection } from './tabs/OverviewSubsection';
export { CollateralSubsection } from './tabs/collateral/CollateralSubsection';
export { TicketingSubsection } from './tabs/TicketingSubsection';
export { AttendanceSubsection } from './tabs/AttendanceSubsection';
