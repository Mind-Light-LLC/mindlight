import { resolvePhilJobId } from './philPolicyEngine.ts';

const WRITE_INTENT_PATTERN =
  /\b(create|draft|write|compose|outline|launch|publish|submit|approve|invite|queue|record|plan|prepare|schedule|start|build|set up|spin up)\b/i;

export type PhilTurnRoutingKind = 'named_job' | 'general_qna' | 'unknown_workflow';

/**
 * `unknown_workflow`: write-style prompt with no named job — routed to open LLM assist + org context
 * (not a hard block; see `runPhilWorkflow`).
 */
export const classifyPhilTurn = ({
  prompt,
  sourceContext,
}: {
  prompt: string;
  sourceContext?: Record<string, unknown> | null;
}): PhilTurnRoutingKind => {
  const resolvedJobId = resolvePhilJobId({ prompt, sourceContext });
  if (resolvedJobId) return 'named_job';
  const normalized = String(prompt || '').toLowerCase();
  if (WRITE_INTENT_PATTERN.test(normalized)) return 'unknown_workflow';
  return 'general_qna';
};
