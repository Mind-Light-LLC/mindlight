/**
 * The stop PhilCore consults before a skill runs, and again before a draft
 * is emitted. A stop carries the fixed reply and a category reason. It does
 * not carry the user's words into the audit reason.
 */

import { classifyPromptSafety, type SafetySide } from './classify.ts';
import { SAFETY_POLICY_VERSION, type SafetyCategory } from './policy.ts';
import { replyFor } from './replies.ts';
import type { SkillDraft } from '../skills/types.ts';
import type { PhilV3Block } from '../envelope.ts';
import type { StreamedBlockSink } from '../ndjsonFrames.io.ts';

export interface SafetyStop {
  status: 'support' | 'denied';
  text: string;
  reason: string;
  category: SafetyCategory;
}

export function safetyStop(text: string, side: SafetySide = 'input'): SafetyStop | null {
  const decision = classifyPromptSafety(text, side);
  if (decision.lane === 'allow' || decision.category === null) return null;
  return {
    status: decision.lane === 'support' ? 'support' : 'denied',
    text: replyFor(decision.category),
    reason: `safety:${decision.category}@${SAFETY_POLICY_VERSION}`,
    category: decision.category,
  };
}

function contentStop(value: unknown): SafetyStop | null {
  if (typeof value === 'string') return safetyStop(value, 'output');
  if (!value || typeof value !== 'object') return null;
  for (const child of Object.values(value)) {
    const stop = contentStop(child);
    if (stop) return stop;
  }
  return null;
}

export function draftSafetyStop(draft: SkillDraft): SafetyStop | null {
  return contentStop([draft.text, draft.blocks, draft.cards, draft.taskActions, draft.draftAction]);
}

export function emitReviewedContent(
  text: string,
  blocks: readonly PhilV3Block[] | undefined,
  onTextDelta?: (delta: string) => void,
  onBlockEvent?: StreamedBlockSink,
): void {
  for (let offset = 0; offset < text.length; offset += 160) {
    onTextDelta?.(text.slice(offset, offset + 160));
  }
  blocks?.forEach((block, index) => {
    if (block.kind !== 'prose' || !onBlockEvent) return;
    onBlockEvent({ phase: 'start', index, kind: 'prose' });
    for (let offset = 0; offset < block.markdown.length; offset += 160) {
      onBlockEvent({ phase: 'delta', index, delta: block.markdown.slice(offset, offset + 160) });
    }
    onBlockEvent({ phase: 'end', index });
  });
}
