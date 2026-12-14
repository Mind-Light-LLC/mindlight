import { WRITE_ACTIONS } from '../../../../api/domains/assistantActionMetadata';
import { declaredEdgeWrites } from '../../../../api/domains/assistantActions/metadata/mod';
import {
  LAM_PRE_F3_EDGE_WRITE_ACTIONS,
  createExpectedRiskResolver,
  riskIsAcceptable,
} from '../../../../../packages/contracts/src/lamRiskPolicy.ts';

const LAM_EDGE_WRITE_ACTIONS = new Set([
  ...LAM_PRE_F3_EDGE_WRITE_ACTIONS,
  'skill_builder',
  'stage_monitor_commit',
  'retire_monitor_commit',
  'stage_widget_create',
  ...declaredEdgeWrites(),
]);

export const expectedRiskForTaskAction = createExpectedRiskResolver([
  ...WRITE_ACTIONS,
  ...LAM_EDGE_WRITE_ACTIONS,
]);
export { riskIsAcceptable };
