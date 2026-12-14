/**
 * @module features/team
 *
 * Team Feature Module — Public API
 * ─────────────────────────────────
 * Organization roster, directory, and team governance.
 */

export { default as TeamView } from './TeamView';
/** Team Chat, its own rail workspace (`?tab=team-chat`) since 2026-11-16. */
export { default as TeamChatView } from './TeamChatView';
/**
 * The sub-tab catalog, exported so `workspaceRegistry.navigable.test.ts` can
 * hold every `team:<subTab>` Phil target to a tab this body renders.
 */
export { TEAM_TAB_GROUPS, RETIRED_TEAM_TAB_HOMES } from './teamTabGroups';
export { default as SettingsSubtab } from './internal/components/SettingsSubtab';

// Data Hook
export { default as useTeamChat } from './hooks/useTeamChat';

/** Unread team-chat count, so the shell can badge the rail from any tab. */
export { default as useTeamChatUnread } from './hooks/useTeamChatUnread';
export {
  buildSystemEventMeta,
  type TeamSystemEvent,
  type SystemEventKind,
  type EntityChip,
  type EntityKind,
} from './utils/teamSystemEvents';

// Data access lives in the API layer: `import { teamApi } from '@api'`.
// It is deliberately NOT re-exported here — this barrel eagerly loads TeamView,
// so re-exporting it would make every teamApi consumer pull the team UI tree.

export {
  openPhilTeamWorkspaceSetup,
  type TeamPhilSetupStepId,
  type TeamWorkspacePhilSnapshot,
} from './utils/openPhilTeamWorkspaceSetup';
