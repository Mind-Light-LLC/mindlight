/**
 * Multi-turn working scratchpad state and bounded prompt formatter for Phil
 * (Edge / Deno runtime). Keeps active goal, confirmed decisions, open
 * questions, and pending staged action compact so 31B context never bloats.
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export interface TurnWorkingState {
  readonly activeGoal: string | null;
  readonly confirmedDecisions: readonly string[];
  readonly openQuestions: readonly string[];
  readonly pendingStagedActionId: string | null;
  readonly updatedAtIso: string;
}

export interface TurnWorkingStatePatch {
  readonly activeGoal?: string | null;
  readonly addDecisions?: readonly string[];
  readonly addOpenQuestions?: readonly string[];
  readonly resolveOpenQuestions?: readonly string[];
  readonly pendingStagedActionId?: string | null;
  readonly updatedAtIso: string;
}

export const MAX_CONFIRMED_DECISIONS = 8;
export const MAX_OPEN_QUESTIONS = 6;
export const MAX_GOAL_CHARS = 160;
export const MAX_ITEM_CHARS = 120;
export const MAX_WORKING_STATE_PROMPT_CHARS = 720;

function cleanText(value: string | null | undefined, maxChars: number): string | null {
  if (typeof value !== 'string') return null;
  const compact = value.replace(/\s+/g, ' ').trim();
  if (!compact) return null;
  if (compact.length <= maxChars) return compact;
  return `${compact.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
}

function normalizeKey(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

function mergeDedupedList(
  existing: readonly string[],
  additions: readonly string[],
  maxItems: number,
  maxChars: number,
  excludeKeys?: ReadonlySet<string>,
): readonly string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushIfUnique = (raw: string) => {
    const cleaned = cleanText(raw, maxChars);
    if (!cleaned) return;
    const key = normalizeKey(cleaned);
    if (excludeKeys?.has(key) || seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  };

  for (const item of existing) pushIfUnique(item);
  for (const item of additions) pushIfUnique(item);

  return result.slice(-maxItems);
}

/** Creates an empty multi-turn working scratchpad state. */
export function createEmptyWorkingState(
  updatedAtIso = new Date(0).toISOString(),
): TurnWorkingState {
  return {
    activeGoal: null,
    confirmedDecisions: [],
    openQuestions: [],
    pendingStagedActionId: null,
    updatedAtIso,
  };
}

/**
 * Pure reducer merging a turn patch into the current working scratchpad:
 * dedupes confirmed decisions and open questions case-insensitively and caps
 * list lengths cleanly so 31B context never bloats.
 */
export function mergeTurnWorkingState(
  current: TurnWorkingState | null | undefined,
  patch: TurnWorkingStatePatch,
): TurnWorkingState {
  const base = current ?? createEmptyWorkingState(patch.updatedAtIso);

  const activeGoal =
    patch.activeGoal !== undefined
      ? cleanText(patch.activeGoal, MAX_GOAL_CHARS)
      : cleanText(base.activeGoal, MAX_GOAL_CHARS);

  const pendingStagedActionId =
    patch.pendingStagedActionId !== undefined
      ? cleanText(patch.pendingStagedActionId, MAX_ITEM_CHARS)
      : cleanText(base.pendingStagedActionId, MAX_ITEM_CHARS);

  const confirmedDecisions = mergeDedupedList(
    base.confirmedDecisions,
    patch.addDecisions ?? [],
    MAX_CONFIRMED_DECISIONS,
    MAX_ITEM_CHARS,
  );

  const resolvedSet = new Set((patch.resolveOpenQuestions ?? []).map(normalizeKey).filter(Boolean));
  const openQuestions = mergeDedupedList(
    base.openQuestions,
    patch.addOpenQuestions ?? [],
    MAX_OPEN_QUESTIONS,
    MAX_ITEM_CHARS,
    resolvedSet,
  );

  return {
    activeGoal,
    confirmedDecisions,
    openQuestions,
    pendingStagedActionId,
    updatedAtIso: patch.updatedAtIso,
  };
}

/**
 * Renders the working scratchpad as a compact markdown block for Phil's prompt,
 * returning an empty string when no active state is present.
 */
export function formatWorkingStateForPrompt(state: TurnWorkingState | null | undefined): string {
  if (!state) return '';

  const lines: string[] = [];
  if (state.activeGoal) {
    lines.push(`- Goal: ${state.activeGoal}`);
  }
  if (state.confirmedDecisions.length > 0) {
    lines.push(`- Confirmed: ${state.confirmedDecisions.join('; ')}`);
  }
  if (state.openQuestions.length > 0) {
    lines.push(`- Open questions: ${state.openQuestions.join('; ')}`);
  }
  if (state.pendingStagedActionId) {
    lines.push(`- Pending staged action: ${state.pendingStagedActionId}`);
  }

  if (lines.length === 0) return '';

  const full = ['### Active Working State', ...lines].join('\n');
  if (full.length <= MAX_WORKING_STATE_PROMPT_CHARS) return full;
  return `${full.slice(0, MAX_WORKING_STATE_PROMPT_CHARS - 3).trimEnd()}...`;
}
