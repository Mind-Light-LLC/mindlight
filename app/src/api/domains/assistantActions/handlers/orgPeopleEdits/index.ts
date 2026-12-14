/**
 * Phil's Organization and people edit handlers (area cell PHIL-EDIT-ORG-PEOPLE).
 * Each runs only after approval; see `guardedUpdate.ts`. The team and
 * member-task handler maps load this module lazily, so it stays out of eager
 * api.js and `actionHandlersRegistry.ts` is untouched.
 */
export { memberTaskUpdate } from './memberTaskUpdate';
export { orgIdentityComplianceStage } from './orgIdentityComplianceStage';
export { orgProfileUpdate } from './orgProfileUpdate';
export { orgRecordExport } from './orgRecordExport';
export { teamMemberUpdate } from './teamMemberUpdate';
