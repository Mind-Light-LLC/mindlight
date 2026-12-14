import { boundBlocksClient } from '../runtime/assistant-session/boundBlocksClient';
import { boundEvidenceVerdictClient } from '../runtime/assistant-session/boundEvidenceVerdictClient';
import type { PhilMessage } from '../types';

export type ExtractedVoiceTurnResult = {
  text: string;
  cards?: PhilMessage['cards'];
  blocks?: PhilMessage['blocks'];
  clarifyQuestions?: PhilMessage['clarifyQuestions'];
  evidenceVerdict?: PhilMessage['evidenceVerdict'];
  draftAction: Record<string, unknown> | null;
  taskActions?: unknown[];
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractVoiceTurnResult(payload: Record<string, unknown>): ExtractedVoiceTurnResult {
  const message = isPlainRecord(payload.message) ? payload.message : null;
  const artifacts = isPlainRecord(payload.artifacts) ? payload.artifacts : null;

  const text =
    typeof message?.text === 'string'
      ? message.text.trim()
      : typeof payload.text === 'string'
        ? payload.text.trim()
        : '';

  const rawCards = Array.isArray(artifacts?.cards)
    ? artifacts.cards
    : Array.isArray(payload.cards)
      ? payload.cards
      : undefined;
  const cards = Array.isArray(rawCards)
    ? (rawCards.filter(isPlainRecord) as unknown as NonNullable<PhilMessage['cards']>)
    : undefined;

  const rawBlocks = Array.isArray(message?.blocks)
    ? message.blocks
    : Array.isArray(payload.blocks)
      ? payload.blocks
      : undefined;
  let blocks: PhilMessage['blocks'];
  if (Array.isArray(rawBlocks)) {
    const bounded = boundBlocksClient(rawBlocks);
    blocks =
      bounded.length > 0 || rawBlocks.length === 0
        ? bounded
        : (rawBlocks.filter(isPlainRecord) as unknown as NonNullable<PhilMessage['blocks']>);
  }

  const rawQuestions = Array.isArray(artifacts?.questions)
    ? artifacts.questions
    : Array.isArray(payload.clarifyQuestions)
      ? payload.clarifyQuestions
      : Array.isArray(payload.questions)
        ? payload.questions
        : undefined;
  const clarifyQuestions = Array.isArray(rawQuestions)
    ? (rawQuestions.filter(isPlainRecord) as unknown as NonNullable<
        PhilMessage['clarifyQuestions']
      >)
    : undefined;

  const evidence = isPlainRecord(message?.evidence) ? message.evidence : null;
  const rawVerdict = isPlainRecord(evidence?.verdict)
    ? evidence.verdict
    : isPlainRecord(payload.evidenceVerdict)
      ? payload.evidenceVerdict
      : undefined;
  const evidenceVerdict = rawVerdict
    ? boundEvidenceVerdictClient(
        rawVerdict as unknown as Parameters<typeof boundEvidenceVerdictClient>[0],
      )
    : undefined;

  const draftAction = isPlainRecord(artifacts?.draftAction)
    ? artifacts.draftAction
    : isPlainRecord(payload.draftAction)
      ? payload.draftAction
      : null;
  const taskActions = Array.isArray(artifacts?.taskActions)
    ? artifacts.taskActions
    : Array.isArray(payload.taskActions)
      ? payload.taskActions
      : undefined;

  return {
    text,
    draftAction,
    ...(taskActions !== undefined ? { taskActions } : {}),
    ...(cards !== undefined ? { cards } : {}),
    ...(blocks !== undefined ? { blocks } : {}),
    ...(clarifyQuestions !== undefined ? { clarifyQuestions } : {}),
    ...(evidenceVerdict !== undefined ? { evidenceVerdict } : {}),
  };
}
