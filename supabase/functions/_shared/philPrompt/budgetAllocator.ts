/**
 * Token-budget allocator. Replaces per-block char slices with one budget and a
 * priority order. Required sections are never dropped. Optional sections fill the
 * remaining budget by priority; the lowest-priority overflow is compressed and
 * then dropped. What was included and dropped is returned for telemetry and
 * provenance.
 */
import type {
  AllocatedSection,
  AllocationResult,
  DroppedSection,
  PhilContextSection,
} from './types.ts';
import { estimateTokens } from './tokenEstimate.ts';

const DEFAULT_ECONOMY_FACTOR = 0.6;
const MIN_COMPRESSED_TOKENS = 48;

export interface AllocateOptions {
  /** Prompt-side token budget for context (completion reserve excluded). */
  totalBudget: number;
  /** Tokens held back for the model completion; subtracted from totalBudget. */
  reserveForCompletion?: number;
  /** Economy mode shrinks the effective budget by economyFactor. */
  economyMode?: boolean;
  economyFactor?: number;
}

function compressBody(body: string, maxTokens: number): string {
  const maxChars = Math.max(0, maxTokens * 4 - 1);
  if (body.length <= maxChars) return body;
  return `${body.slice(0, maxChars)}…`;
}

/** Apply a hard per-section ceiling before any budget decision. */
function applyMaxTokens(section: PhilContextSection): { body: string; cappedByMax: boolean } {
  if (!section.maxTokens) return { body: section.body, cappedByMax: false };
  const capped = compressBody(section.body, section.maxTokens);
  return { body: capped, cappedByMax: capped.length < section.body.length };
}

export function allocateContextBudget(
  sections: PhilContextSection[],
  options: AllocateOptions,
): AllocationResult {
  const { totalBudget, reserveForCompletion = 0, economyMode = false } = options;
  const economyFactor = options.economyFactor ?? DEFAULT_ECONOMY_FACTOR;

  const usableBudget = Math.max(0, totalBudget - reserveForCompletion);
  const effectiveBudget = Math.floor(usableBudget * (economyMode ? economyFactor : 1));

  // Decide inclusion in priority order; render order is restored later via `order`.
  const ordered = sections
    .map((section, order) => ({ section, order }))
    .sort((a, b) => {
      const ar = a.section.required ? 0 : 1;
      const br = b.section.required ? 0 : 1;
      if (ar !== br) return ar - br;
      if (a.section.priority !== b.section.priority) {
        return a.section.priority - b.section.priority;
      }
      return a.order - b.order;
    });

  const included: AllocatedSection[] = [];
  const dropped: DroppedSection[] = [];
  let remaining = effectiveBudget;

  for (const { section, order } of ordered) {
    const { body: baseBody, cappedByMax } = applyMaxTokens(section);
    const cost = estimateTokens(baseBody);

    if (section.required) {
      // Always included, even if it pushes us over budget.
      included.push({
        ...section,
        body: baseBody,
        estimatedTokens: cost,
        compressed: cappedByMax,
        order,
      });
      remaining -= cost;
      continue;
    }

    if (cost <= remaining) {
      included.push({
        ...section,
        body: baseBody,
        estimatedTokens: cost,
        compressed: cappedByMax,
        order,
      });
      remaining -= cost;
      continue;
    }

    const compressible = section.compressible !== false;
    const floor = section.minTokens ?? MIN_COMPRESSED_TOKENS;
    if (compressible && remaining >= floor) {
      const body = compressBody(baseBody, remaining);
      const compressedCost = estimateTokens(body);
      included.push({ ...section, body, estimatedTokens: compressedCost, compressed: true, order });
      remaining -= compressedCost;
      continue;
    }

    dropped.push({
      id: section.id,
      priority: section.priority,
      estimatedTokens: cost,
      reason: 'budget',
    });
  }

  const usedTokens = included.reduce((sum, s) => sum + s.estimatedTokens, 0);
  return { included, dropped, effectiveBudget, usedTokens, economyMode };
}
