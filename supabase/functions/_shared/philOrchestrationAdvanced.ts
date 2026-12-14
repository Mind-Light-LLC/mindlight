/**
 * Roadmap: parallel `phil_jobs`, per-sub-LLM JSON schemas, spend quotas (P1 / multi-agent 3–5).
 * The production path today is sequential.
 */

export type OrchParallelismBudget = {
  /** Max concurrent specialist calls (1 = sequential only). */
  maxParallel: number;
  /** Reserved for per-org token/USD caps. */
  maxSubCallsPerRun: number;
};

export const DEFAULT_ORCH_PARALLEL_BUDGET: OrchParallelismBudget = {
  maxParallel: 1,
  maxSubCallsPerRun: 4,
};

/** Placeholder guard for future parallel fan-out. */
export function assertWithinParallelBudget(
  budget: OrchParallelismBudget,
  runningCount: number,
): void {
  if (runningCount > budget.maxParallel) {
    throw new Error(`Orchestration parallelism cap exceeded (max ${budget.maxParallel})`);
  }
}
