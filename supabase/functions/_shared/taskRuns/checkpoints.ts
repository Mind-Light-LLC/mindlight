/**
 * Step checkpoints and resume payloads for multi-step headless task runs
 * (Phil v1 track B1/B2). A resume is settled from the step ledger
 * (`runResume.ts`), never by telling the model what it already did.
 * Pure functions only, no `any`, no em dashes.
 */

export interface TaskRunStepCheckpoint {
  stepIndex: number;
  turnIndex: number;
  toolCall: string;
  resultDigest: string;
  completedAt: string;
}

export interface TaskRunResumePayload {
  fromRunId: string;
  /**
   * The run's identity in the step ledger (`steps.ts`): the first job's id,
   * carried by every resume so all of its jobs share one sequence of steps.
   */
  runKey?: string;
  resumeAtStep: number;
  completedSteps: readonly TaskRunStepCheckpoint[];
  approvalOutcome?: 'approved' | 'declined';
  workItemId?: string;
  /** sha256 of the decided `draft_action` (approvalWakeHook.ts), recorded on the decision step. */
  payloadHash?: string;
}

const MAX_DIGEST_CHARS = 240;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function parseStepCheckpoint(raw: unknown): TaskRunStepCheckpoint | null {
  if (!isRecord(raw)) return null;
  const { stepIndex, turnIndex, toolCall, resultDigest, completedAt } = raw;
  if (!isNonNegativeInt(stepIndex) || !isNonNegativeInt(turnIndex)) return null;
  if (typeof toolCall !== 'string' || toolCall.trim().length === 0) return null;
  if (typeof resultDigest !== 'string') return null;
  if (typeof completedAt !== 'string' || completedAt.trim().length === 0) return null;
  return {
    stepIndex,
    turnIndex,
    toolCall: toolCall.trim(),
    resultDigest,
    completedAt: completedAt.trim(),
  };
}

/**
 * Parses a resume payload from either `job.payload` (reading `payload.resume`)
 * or a direct resume record. Returns null when absent or invalid.
 */
export function parseResumePayload(payload: Record<string, unknown>): TaskRunResumePayload | null {
  if ('resume' in payload && !isRecord(payload.resume)) {
    return null;
  }
  const candidate = isRecord(payload.resume) ? payload.resume : payload;
  const fromRunId = typeof candidate.fromRunId === 'string' ? candidate.fromRunId.trim() : '';
  const resumeAtStep = candidate.resumeAtStep;
  if (!fromRunId) return null;
  if (typeof resumeAtStep !== 'number' || !Number.isInteger(resumeAtStep) || resumeAtStep <= 0) {
    return null;
  }

  const rawSteps = candidate.completedSteps;
  if (rawSteps !== undefined && !Array.isArray(rawSteps)) {
    return null;
  }
  const completedSteps: TaskRunStepCheckpoint[] = [];
  if (Array.isArray(rawSteps)) {
    for (const item of rawSteps) {
      const parsed = parseStepCheckpoint(item);
      if (!parsed) return null;
      completedSteps.push(parsed);
    }
  }

  const outcome = candidate.approvalOutcome;
  if (outcome !== undefined && outcome !== 'approved' && outcome !== 'declined') {
    return null;
  }

  const rawWorkItem = candidate.workItemId;
  if (
    rawWorkItem !== undefined &&
    (typeof rawWorkItem !== 'string' || rawWorkItem.trim().length === 0)
  ) {
    return null;
  }
  const workItemId = typeof rawWorkItem === 'string' ? rawWorkItem.trim() : undefined;

  const rawRunKey = candidate.runKey;
  if (
    rawRunKey !== undefined &&
    (typeof rawRunKey !== 'string' || rawRunKey.trim().length === 0 || rawRunKey.length > 200)
  ) {
    return null;
  }
  const runKey = typeof rawRunKey === 'string' ? rawRunKey.trim() : undefined;

  const rawHash = candidate.payloadHash;
  if (rawHash !== undefined && (typeof rawHash !== 'string' || !/^[0-9a-f]{64}$/.test(rawHash))) {
    return null;
  }

  return {
    fromRunId,
    resumeAtStep,
    completedSteps,
    ...(outcome ? { approvalOutcome: outcome } : {}),
    ...(workItemId ? { workItemId } : {}),
    ...(runKey ? { runKey } : {}),
    ...(typeof rawHash === 'string' ? { payloadHash: rawHash } : {}),
  };
}

/**
 * Builds a deterministic checkpoint record for a completed task run step.
 */
export function buildStepCheckpoint(input: {
  stepIndex: number;
  turnIndex: number;
  toolCall: string;
  resultSummary: string;
  stagedWorkItemIds: readonly string[];
  completedAt: string;
}): TaskRunStepCheckpoint {
  const stepIndex = Math.max(0, Math.trunc(input.stepIndex));
  const turnIndex = Math.max(0, Math.trunc(input.turnIndex));
  const toolCall = input.toolCall.trim() || 'headless_turn';
  const normalizedSummary = input.resultSummary.trim().replace(/\s+/g, ' ');
  const stagedSuffix =
    input.stagedWorkItemIds.length > 0 ? ` [staged: ${input.stagedWorkItemIds.join(', ')}]` : '';
  const baseDigest = normalizedSummary.slice(0, MAX_DIGEST_CHARS) || 'completed';
  return {
    stepIndex,
    turnIndex,
    toolCall,
    resultDigest: `${baseDigest}${stagedSuffix}`,
    completedAt: input.completedAt,
  };
}
