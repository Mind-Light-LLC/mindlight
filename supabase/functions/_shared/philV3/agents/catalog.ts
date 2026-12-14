/**
 * The sub-agent catalog: ONE line per registered agent, and nothing else.
 *
 * A later cell adds its agent with exactly one line here:
 *
 *   export { spec as grants } from './grants/spec.ts';
 *
 * The export name is the agent id. `registry.ts` reads this module's namespace,
 * so the registry itself is never edited. Offer order is the namespace order,
 * which the language fixes as the export names sorted, so it is stable no
 * matter where a line lands. Empty until the first agent cell lands.
 */

export { spec as auditor } from './auditor/spec.ts';
export { spec as board } from './board/spec.ts';
export { spec as cases } from './cases/spec.ts';
export { spec as compliance } from './compliance/spec.ts';
export { spec as development } from './development/spec.ts';
export { spec as disbursements } from './disbursements/spec.ts';
export { spec as grants } from './grants/spec.ts';
export { spec as programs } from './programs/spec.ts';
export { spec as verification } from './verification/spec.ts';
