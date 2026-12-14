/** Prefer the first array-shaped value; fall through to `secondary` when absent or non-array. */
function firstArray(primary: unknown, secondary: unknown): unknown[] {
  if (Array.isArray(primary)) return primary;
  if (Array.isArray(secondary)) return secondary;
  return [];
}

export type PhilTacticalTraceMerge = {
  workflowTrace: unknown[];
  phaseSummary: unknown[];
  toolTrace: unknown[];
  researchTrace: unknown[];
};

/**
 * Consolidates tactical trace arrays from a shaped tactical `response` and raw `data`
 * (legacy `response.x || data?.x || []`, with strict array coercion).
 */
export function mergePhilTacticalResponseFields(
  response: Record<string, unknown>,
  data?: Record<string, unknown> | null,
): PhilTacticalTraceMerge {
  const d = data ?? {};
  return {
    workflowTrace: firstArray(response.workflowTrace, d.workflowTrace),
    phaseSummary: firstArray(response.phaseSummary, d.phaseSummary),
    toolTrace: firstArray(response.toolTrace, d.toolTrace),
    researchTrace: firstArray(response.researchTrace, d.researchTrace),
  };
}
