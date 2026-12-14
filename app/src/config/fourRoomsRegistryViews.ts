/**
 * Shared deferred bundle for secondary workspace entries
 * (`phil`, `events`, `client-portal`, `platform-admin`)
 * in `workspaceRegistry.ts` (`< 70 KB` gzipped, zero initial shell cost).
 */
export { PhilTabBody } from '@features/phil-page';
export { EventManager, EventsView } from '@features/events';
export { PlatformAdminView, VideoProjectsView } from '@features/dashboard';
