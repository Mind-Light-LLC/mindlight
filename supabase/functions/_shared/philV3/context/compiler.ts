/**
 * The context compiler: one admission check across everything a turn sends.
 *
 * WHY. The aware loop assembled its prompt from independently capped parts: the
 * system prompt, the tool schemas, an org snapshot, recalled memory, grounded
 * reads, up to twelve prior messages, the message itself, plus a tool-result
 * allowance and the output reservation. Each part had its own cap and nothing
 * summed them, so no single place could say what a turn costs or refuse to let
 * it grow. This module is that place.
 *
 * WHAT IT DOES (Codex build plan section 5, steps 1 to 4, deterministic):
 *   1. Filter by organization and visibility BEFORE ranking, so a section that
 *      belongs to another org, or that the asker may not see, is never a
 *      candidate at all.
 *   2. Keep every `required` section (policy, current intent, open decisions,
 *      exact references). Required sections are never traded for budget; when
 *      they alone exceed it the report says `overBudget` and the caller narrows
 *      the task instead of silently discarding protected state.
 *   3. Reserve output and tool-result capacity first.
 *   4. Fill what remains greedily by value per token.
 *
 * `_shared/philPrompt/budgetAllocator.ts` is the older v1-era allocator; it
 * ranks by fixed priority, has no org or visibility filter and no tool reserve,
 * and only tests reach it. Its token estimate is reused here.
 *
 * Pure: no I/O, no clock, no randomness. Same input, same output, same order.
 * The numbers it is fed live in `budget.ts` and are `ration` shims. No `any`.
 */

import { estimateTokens } from '../../philPrompt/tokenEstimate.ts';

export { estimateTokens };

/** What a section is, for the budget report. */
export type ContextSectionKind =
  | 'policy'
  | 'tools'
  | 'intent'
  | 'decision'
  | 'reference'
  | 'clock'
  | 'baseline'
  | 'memory'
  | 'evidence'
  | 'activity'
  | 'donors'
  | 'gifts'
  | 'grants'
  | 'funds'
  | 'applications'
  | 'history';

/** Who may see a section. `org` is anyone on the team; `user` is the asker only. */
export type ContextVisibility = 'org' | 'user';

export interface ContextSection {
  /** Stable id, unique within one compile. Ties break on it. */
  id: string;
  kind: ContextSectionKind;
  /** Kept regardless of budget. */
  required: boolean;
  /** The text the model will read. */
  content: string;
  /** Token estimate. Absent means estimate from `content`. */
  tokensEstimate?: number;
  /** Relative usefulness, 0 or more. Only optional sections are ranked by it. */
  value: number;
  /** Owning organization. Absent means org-neutral (policy, tools, clock). */
  orgId?: string;
  /** Absent means `org`. */
  visibility?: ContextVisibility;
  /** For `user` visibility: whose it is. */
  ownerUserId?: string;
}

export interface ContextBudgetLimits {
  /** The most input tokens one turn may send, all sections included. */
  inputCeiling: number;
  /** Held for the model's reply. */
  outputReserve: number;
  /** Held for tool results the turn may still read. */
  toolResultReserve: number;
}

export interface ContextViewer {
  orgId: string;
  userId?: string;
}

/** Per-kind token totals, for the turn log. */
export type KindTotals = Partial<Record<ContextSectionKind, number>>;

export interface ContextBudgetReport {
  inputCeiling: number;
  outputReserve: number;
  toolResultReserve: number;
  /** inputCeiling minus both reserves, floored at 0. */
  available: number;
  requiredTokens: number;
  optionalTokens: number;
  usedTokens: number;
  /** True when required sections alone exceed `available`. */
  overBudget: boolean;
  byKind: KindTotals;
  /** Ids dropped for budget, sorted. */
  dropped: string[];
  /** Ids refused by the org or visibility filter, in input order. */
  filtered: string[];
}

export interface CompiledContext {
  /** Admitted sections, in their original input order. */
  sections: ContextSection[];
  report: ContextBudgetReport;
}

export function tokensOf(section: ContextSection): number {
  const t = section.tokensEstimate;
  if (typeof t === 'number' && Number.isFinite(t) && t >= 0) return Math.ceil(t);
  return estimateTokens(section.content);
}

function nonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Step 1: the org and visibility filter. */
export function isVisibleTo(section: ContextSection, viewer: ContextViewer): boolean {
  if (section.orgId !== undefined && section.orgId !== viewer.orgId) return false;
  if ((section.visibility ?? 'org') === 'user') {
    return viewer.userId !== undefined && section.ownerUserId === viewer.userId;
  }
  return true;
}

/** Higher value per token first; ties by higher value, then id, so the order is total. */
function rankOptional(a: ContextSection, b: ContextSection): number {
  const da = a.value / Math.max(1, tokensOf(a));
  const db = b.value / Math.max(1, tokensOf(b));
  if (da !== db) return db - da;
  if (a.value !== b.value) return b.value - a.value;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function compileContext(
  candidates: readonly ContextSection[],
  viewer: ContextViewer,
  limits: ContextBudgetLimits,
): CompiledContext {
  const inputCeiling = nonNegative(limits.inputCeiling);
  const outputReserve = nonNegative(limits.outputReserve);
  const toolResultReserve = nonNegative(limits.toolResultReserve);
  const available = Math.max(0, inputCeiling - outputReserve - toolResultReserve);

  const filtered: string[] = [];
  const visible: ContextSection[] = [];
  for (const section of candidates) {
    if (isVisibleTo(section, viewer)) visible.push(section);
    else filtered.push(section.id);
  }

  const admitted = new Set<string>();
  let requiredTokens = 0;
  for (const section of visible) {
    if (!section.required) continue;
    admitted.add(section.id);
    requiredTokens += tokensOf(section);
  }

  let remaining = available - requiredTokens;
  let optionalTokens = 0;
  const dropped: string[] = [];
  const optional = visible.filter((s) => !s.required && s.content.length > 0).sort(rankOptional);
  for (const section of optional) {
    const cost = tokensOf(section);
    if (section.value > 0 && cost <= remaining) {
      admitted.add(section.id);
      remaining -= cost;
      optionalTokens += cost;
    } else {
      dropped.push(section.id);
    }
  }

  const sections = visible.filter((s) => admitted.has(s.id));
  const byKind: KindTotals = {};
  for (const section of sections) {
    byKind[section.kind] = (byKind[section.kind] ?? 0) + tokensOf(section);
  }
  return {
    sections,
    report: {
      inputCeiling,
      outputReserve,
      toolResultReserve,
      available,
      requiredTokens,
      optionalTokens,
      usedTokens: requiredTokens + optionalTokens,
      overBudget: requiredTokens > available,
      byKind,
      dropped: dropped.sort(),
      filtered,
    },
  };
}
