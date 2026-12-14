/**
 * @module features/settings
 */
export { default as SettingsView } from './SettingsView';
/** Settings as a pop-up over the workspace; the shell lazy-loads it from the registry. */
export { SettingsDialog } from './SettingsDialog';
/**
 * The panel catalog, exported so `workspaceRegistry.navigable.test.ts` can
 * hold every `settings:<panel>` Phil target to a panel this body renders.
 */
export {
  SETTINGS_NAV_GROUPS,
  defaultSettingsPanelForStakeholder,
  getSettingsNavGroupsForStakeholder,
  isStakeholderSettingsPanelAdminOnly,
} from './shell/settingsNavModel';
/** Panels that left Settings and forward elsewhere; a `settings:<panel>` link to one still lands. */
export { REHOMED_PANELS as SETTINGS_REHOMED_PANELS } from './SettingsView';
export { default as BillingView } from './billing';
