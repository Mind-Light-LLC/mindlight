/**
 * Canonical Phil public barrel (Edge / Deno runtime).
 *
 * Single unversioned import surface re-exporting the Phil spine (`../philV3/mod.ts`),
 * consolidated runtime flags (`./runtimeFlags.ts`), and Phase 1-3 canonical modules
 * plus the 5-box turn pipeline (`./turnPipeline.ts`).
 *
 * No `any`. No em dashes. Deployed via one-trunk `--yes`.
 */

export * from '../philV3/mod.ts';
export * from './runtimeFlags.ts';
export * from './dataStandard.ts';
export * from './connectorAccess.ts';
export * from './localeMatch.ts';
export * from './turnPosture.ts';
export * from './cadenceMemory.ts';
export * from './domainAccessFilter.ts';
export * from './teamActivityPulse.ts';
export * from './episodicMemory.ts';
export * from './turnWorkingState.ts';
export * from './teammateMouth.ts';
export * from './prodTelemetry.ts';
export * from './turnPipeline.ts';
export * from './vllmBudgetClamp.ts';
export * from './networkWave1Tools.ts';
export * from './proactivePressPolicy.ts';
