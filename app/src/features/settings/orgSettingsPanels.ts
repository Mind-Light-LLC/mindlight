/** Settings hub panels that change organization-wide configuration (not personal / Phil UI prefs). */
const ORG_SETTINGS_ADMIN_ONLY_PANELS = new Set([
  'organization-profile',
  'team-permissions',
  'billing',
  'workspace-store',
]);

export const ORG_SETTINGS_ADMIN_ONLY_MESSAGE =
  'Organization settings can only be changed by organization administrators.';

export function isOrgSettingsAdminOnlyPanel(panel: string | null | undefined): boolean {
  if (panel == null || panel === '') return false;
  return ORG_SETTINGS_ADMIN_ONLY_PANELS.has(String(panel));
}
