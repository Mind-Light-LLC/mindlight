/**
 * The single canonical path from a typed context pack to a model prompt string.
 *
 * Budgeting is token-based and priority-driven, the output is deterministic, and
 * the included/dropped section ids plus the token estimate are returned so a run
 * can log exactly what the model saw. This is the replacement for hand-assembled,
 * char-sliced prompt templates.
 */
import type { PhilPromptContext, RenderedPrompt } from './types.ts';
import { allocateContextBudget, type AllocateOptions } from './budgetAllocator.ts';
import { renderPhilPrompt } from './renderPrompt.ts';
import { estimateTokens } from './tokenEstimate.ts';

export type BuildModelPromptOptions = AllocateOptions;

export function buildModelPrompt(
  context: PhilPromptContext,
  options: BuildModelPromptOptions,
): RenderedPrompt {
  const allocation = allocateContextBudget(context.sections, options);
  const prompt = renderPhilPrompt({
    preamble: context.preamble,
    sections: allocation.included,
    userRequest: context.userRequest,
  });

  return {
    prompt,
    estimatedTokens: estimateTokens(prompt),
    includedSectionIds: allocation.included.map((s) => s.id),
    droppedSectionIds: allocation.dropped.map((s) => s.id),
    effectiveBudget: allocation.effectiveBudget,
    economyMode: allocation.economyMode,
  };
}
