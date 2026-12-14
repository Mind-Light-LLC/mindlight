export { SettingsLayout } from './SettingsLayout';
export { SettingsNav } from './SettingsNav';
export { SettingsSection } from './SettingsSection';
export { SettingsPanelHeader } from './SettingsPanelHeader';
export { SettingsGroup, SettingsRow } from './SettingsGroup';
export { SettingsField } from './SettingsField';
export { SettingsSaveBar } from './SettingsSaveBar';
/*
 * `renderSettingsPanel` is deliberately NOT re-exported here.
 *
 * It is the panel ROUTER: it imports Billing, Security, Giving, Phil AI, Team
 * and the rest. Twenty-two of those panel files import `SETTINGS_THEME` from
 * this barrel. Re-exporting the router therefore closed a cycle
 *
 *     shell/index.ts -> renderSettingsPanel -> billing/PlanDetail -> shell/index.ts
 *
 * and a module that dereferences the theme at MODULE SCOPE (rather than inside
 * a render) sees `undefined` on the way back round. `PlanDetail`'s
 * `colHeadStyle` does exactly that, so evaluating the barrel threw
 * "Cannot read properties of undefined (reading 'muted')".
 *
 * The browser bundler happened to order the graph so this never surfaced, which
 * is the dangerous part: it was one export-order change away from a runtime
 * crash on the Billing panel, with nothing in the repo asserting otherwise. It
 * was found because an SSR harness evaluates the same graph without that luck.
 *
 * The fix is structural rather than per-file: the router is not shell chrome,
 * so it does not belong in the shell's public surface. Its one consumer
 * (`SettingsView`) imports it directly and the cycle cannot re-form.
 */
export { SETTINGS_NAV_GROUPS } from './settingsNavModel';
export type { SettingsNavItem } from './settingsNavModel';
export { SETTINGS_SURFACE_VARS, SETTINGS_THEME, SETTINGS_TYPE } from './settingsTheme';
export {
  useSettingsNavCollapsed,
  SETTINGS_NAV_COLLAPSED_KEY,
} from '../hooks/useSettingsNavCollapsed';
