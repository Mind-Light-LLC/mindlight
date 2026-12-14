import {
  createExpectedRiskResolver,
  riskIsAcceptable,
  type LamRiskClass,
} from '../../../../packages/contracts/src/lamRiskPolicy.ts';
import { derivedCommitNames } from './tools/derived/lists.ts';

export type { LamRiskClass };
export { riskIsAcceptable };
export const expectedRiskForTaskAction = createExpectedRiskResolver(derivedCommitNames());
