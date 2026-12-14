/**
 * philPrompt: one typed context pack, one token budget, one deterministic render.
 *
 * This is the canonical model-prompt assembly contract. It replaces hand-built,
 * char-sliced prompt templates. A `PhilPromptContext` is the single source of
 * truth for what the model may see; the budget allocator decides what fits; the
 * renderer turns the result into a deterministic string. The same pack can be
 * exported for provenance, so there is no drift between what we log and what the
 * model actually saw.
 */

export const PHIL_PROMPT_CONTEXT_VERSION = '1.0.0' as const;

/** Lower number = more important. Kept first when the budget is tight. */
export type SectionPriority = number;

export interface PhilContextSection {
  /** Stable id for telemetry and provenance, e.g. 'verified_calculations'. */
  id: string;
  /** Block header rendered into the prompt. */
  title: string;
  /** Serialized content. Callers serialize; the engine treats it as opaque text. */
  body: string;
  /** Ranking under budget pressure. Lower is kept first. */
  priority: SectionPriority;
  /** Never dropped. May still be capped by maxTokens. Defaults to false. */
  required?: boolean;
  /** May be head-truncated to fit remaining budget. Defaults to true. */
  compressible?: boolean;
  /** Hard per-section ceiling in tokens, applied before global budgeting. */
  maxTokens?: number;
  /** Floor below which compression is noise: drop instead. */
  minTokens?: number;
}

export interface PhilPromptContext {
  schemaVersion: typeof PHIL_PROMPT_CONTEXT_VERSION;
  /** System role and always-on rules. Always rendered first, never dropped. */
  preamble: string;
  sections: PhilContextSection[];
  /** The user's ask. Always rendered last, never dropped. */
  userRequest: string;
}

export interface AllocatedSection extends PhilContextSection {
  estimatedTokens: number;
  compressed: boolean;
  /** Declared position in the pack, used to restore render order. */
  order: number;
}

export interface DroppedSection {
  id: string;
  priority: SectionPriority;
  estimatedTokens: number;
  reason: 'budget';
}

export interface AllocationResult {
  included: AllocatedSection[];
  dropped: DroppedSection[];
  effectiveBudget: number;
  usedTokens: number;
  economyMode: boolean;
}

export interface RenderedPrompt {
  prompt: string;
  estimatedTokens: number;
  includedSectionIds: string[];
  droppedSectionIds: string[];
  effectiveBudget: number;
  economyMode: boolean;
}
