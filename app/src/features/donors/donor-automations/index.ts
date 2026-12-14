/**
 * Donor automations: stored "when X, do Y" stewardship rules, checked in the
 * browser when Outreach > Automations opens. No scheduler, and no rule sends.
 */
export { default as AutomationsView } from './AutomationsView';
export { describeRule, TRIGGER_CATALOG, ACTION_CATALOG } from './automationCatalog';
export {
  aggregateAutomationDonors,
  describeLastChecked,
  matchRule,
  newMatches,
} from './automationModel';
export type { AutomationDonor, AutomationMatch } from './automationModel';
