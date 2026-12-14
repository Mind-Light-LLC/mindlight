/**
 * Assemble one aware turn's context through the compiler (Edge / Deno runtime).
 *
 * The loop used to join its context block and prior turns directly, each part
 * under its own cap. It now hands every part to `compileContext` as a candidate
 * section and sends only what the compiler admits, so the whole request (system
 * prompt, tool schemas, context, history, message) sits under one ceiling with
 * output and tool-result capacity reserved first, and every turn logs the split.
 *
 * Required: the system prompt and its per-turn half (policy), the offered tool
 * schemas, the org baseline (exact references), the org-clock line and the
 * message (intent). Optional, ranked by value per token: grounded reads,
 * recalled memory, extra sources (later cells add them here), and prior turns.
 * Prior turns are kept as a contiguous NEWEST suffix: a dropped turn takes every
 * older one with it, so the model never reads a conversation with a hole in it.
 *
 * The block keeps the loop's order, weakest claim to strongest: baseline,
 * recalled memory, extra sources, grounded reads, then the clock line.
 */

import {
  compileContext,
  isVisibleTo,
  tokensOf,
  type ContextBudgetReport,
  type ContextSection,
} from './compiler.ts';
import { turnBudgetLimits } from './budget.ts';
import type { ProviderToolTurn } from '../providers/types.ts';
import type { AwareTurnArgs, RetrievedSource } from '../agent/types.ts';
import { serializeBaseline } from '../agent/loop/baseline.ts';
import {
  memoryReaderId,
  nonprofitIdForRecall,
  serializeRecalled,
} from '../agent/loop/memoryRecall.ts';
import { buildOrgClockGrounding } from '../orgClock.io.ts';

/**
 * Relative value of each optional section. Domain judgement, not a model fact:
 * live grounded rows outrank recalled memory, and recent turns outrank old ones.
 */
export const SECTION_VALUE = {
  grounding: 10,
  memory: 4,
  historyNewest: 8,
  historyStep: 0.5,
  historyFloor: 1,
} as const;

export interface TurnContextInput {
  /** The asking org. Sections that name another org are filtered before ranking. */
  nonprofitId: string;
  userId?: string;
  system: string;
  volatileSystem: string;
  /** The tool definitions offered this turn, as sent to the provider. */
  tools: readonly unknown[];
  baseline: string;
  recalled: string;
  grounding: string;
  clock: string;
  message: string;
  /** Prior turns, oldest first, already mapped for the provider. */
  priorTurns: ProviderToolTurn[];
  maxTokens?: number;
  /** Further optional sources, rendered after recalled memory. */
  extra?: ContextSection[];
}

export interface TurnContext {
  contextBlock: string;
  priorTurns: ProviderToolTurn[];
  report: ContextBudgetReport;
  admittedSectionIds: Set<string>;
}

function turnText(turn: ProviderToolTurn): string {
  if (turn.kind === 'user') return turn.text;
  return JSON.stringify(turn);
}

/** Clamp a budget input the same way `compileContext` does, so `available` matches. */
function nonNeg(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function historySections(turns: ProviderToolTurn[]): ContextSection[] {
  const n = turns.length;
  return turns.map((turn, i) => ({
    id: `history:${String(i).padStart(3, '0')}`,
    kind: 'history',
    required: false,
    content: turnText(turn),
    value: Math.max(
      SECTION_VALUE.historyFloor,
      SECTION_VALUE.historyNewest - (n - 1 - i) * SECTION_VALUE.historyStep,
    ),
  }));
}

export function compileTurnContext(input: TurnContextInput): TurnContext {
  const viewer = {
    orgId: input.nonprofitId,
    ...(input.userId ? { userId: input.userId } : {}),
  };
  const block: ContextSection[] = [
    { id: 'baseline', kind: 'baseline', required: true, content: input.baseline, value: 0 },
    {
      id: 'memory',
      kind: 'memory',
      required: false,
      content: input.recalled,
      value: SECTION_VALUE.memory,
    },
    ...(input.extra ?? []),
    {
      id: 'grounding',
      kind: 'evidence',
      required: false,
      content: input.grounding,
      value: SECTION_VALUE.grounding,
    },
    { id: 'clock', kind: 'clock', required: true, content: input.clock, value: 0 },
  ];
  const fixed: ContextSection[] = [
    { id: 'system', kind: 'policy', required: true, content: input.system, value: 0 },
    { id: 'system:turn', kind: 'policy', required: true, content: input.volatileSystem, value: 0 },
    {
      id: 'tools',
      kind: 'tools',
      required: true,
      content: input.tools.length > 0 ? JSON.stringify(input.tools) : '',
      value: 0,
    },
    { id: 'message', kind: 'intent', required: true, content: input.message, value: 0 },
  ];
  const history = historySections(input.priorTurns);

  // Admit prior turns as a contiguous NEWEST suffix BEFORE the compiler's
  // greedy value-per-token pass, so the budget and the report describe what is
  // actually sent. The compiler admits optional sections by density, which can
  // charge the budget for short older turns and then drop a long newest turn;
  // applying the suffix rule as a post-hoc slice over already-admitted sections
  // would then discard those charged turns without tallying them as dropped or
  // freeing their budget. Walking newest-first here admits only the contiguous
  // newest slice that fits, marks the rest `value: 0` so the compiler reports
  // them as dropped, and lets the greedy pass see the budget the suffix actually
  // spent, keeping high-value optional sections (grounding, memory) from
  // losing budget to history that is later thrown away.
  const limits = turnBudgetLimits(input.maxTokens);
  const available = Math.max(
    0,
    nonNeg(limits.inputCeiling) - nonNeg(limits.outputReserve) - nonNeg(limits.toolResultReserve),
  );
  let remaining = available;
  for (const section of [...fixed, ...block]) {
    if (section.required && isVisibleTo(section, viewer)) remaining -= tokensOf(section);
  }
  let keepFrom = history.length;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const cost = tokensOf(history[i]);
    if (cost > remaining) {
      for (let j = i; j >= 0; j -= 1) history[j] = { ...history[j], value: 0 };
      break;
    }
    history[i] = { ...history[i], required: true };
    remaining -= cost;
    keepFrom = i;
  }

  const compiled = compileContext([...fixed, ...block, ...history], viewer, limits);
  const admittedSectionIds = new Set(compiled.sections.map((s) => s.id));
  const blockIds = new Set(block.map((s) => s.id));
  const contextBlock = compiled.sections
    .filter((s) => blockIds.has(s.id) && s.content.length > 0)
    .map((s) => s.content)
    .join('\n\n');
  return {
    contextBlock,
    priorTurns: input.priorTurns.slice(keepFrom),
    report: compiled.report,
    admittedSectionIds,
  };
}

/** What the loop has already built when it assembles the turn. */
export interface AwareTurnParts {
  system: string;
  volatileSystem: string;
  tools: readonly unknown[];
  recalled: RetrievedSource[];
  grounding: string;
  observedClock: number | null;
  priorTurns: ProviderToolTurn[];
  extra?: ContextSection[];
  /**
   * Optional Layer 2 stable org memory snapshot text already embedded in `system`.
   * When non-empty on a resolved organization turn, `assembleAwareTurnContext`
   * omits the duplicated org profile, active program descriptions, and durable
   * memories already carried in Layer 2 from the per-turn `user` contextBlock.
   */
  layer2OrgMemory?: string;
}

function isMemoryInLayer2(source: RetrievedSource, layer2Text: string): boolean {
  if (layer2Text.length === 0 || !source.memory?.id) return false;
  return layer2Text.includes(`(memory: ${source.memory.id})`);
}

/** The loop's one call: serialize the parts, compile them, log the split. */
export function assembleAwareTurnContext(args: AwareTurnArgs, parts: AwareTurnParts): TurnContext {
  const layer2Text = (parts.layer2OrgMemory ?? '').trim();
  const hasLayer2OrgSnapshot =
    layer2Text.length > 0 && Boolean(args.baseline.snapshot.organization);
  const perTurnRecalled = hasLayer2OrgSnapshot
    ? parts.recalled.filter((source) => !isMemoryInLayer2(source, layer2Text))
    : parts.recalled;
  const memories: ContextSection[] = perTurnRecalled.flatMap((source, index) => {
    const memory = source.memory;
    if (!memory) return [];
    return [
      {
        id: `memory:${index}:${memory.id}`,
        kind: 'memory',
        required: false,
        content: serializeRecalled([source]),
        value: SECTION_VALUE.memory,
        orgId: memory.nonprofitId,
        visibility: memory.visibility === 'team' ? 'org' : 'user',
        ownerUserId: memoryReaderId(memory),
      },
    ];
  });
  const out = compileTurnContext({
    nonprofitId: nonprofitIdForRecall(args),
    userId: args.readContext.capabilityContext?.userId ?? undefined,
    system: parts.system,
    volatileSystem: parts.volatileSystem,
    tools: parts.tools,
    baseline: serializeBaseline(
      args.baseline,
      hasLayer2OrgSnapshot ? { omitLayer2OrgAndPrograms: true } : undefined,
    ),
    recalled: serializeRecalled(perTurnRecalled.filter((source) => source.memory === undefined)),
    grounding: parts.grounding,
    clock: buildOrgClockGrounding(parts.observedClock),
    message: args.message,
    priorTurns: parts.priorTurns,
    ...(typeof args.maxTokens === 'number' ? { maxTokens: args.maxTokens } : {}),
    extra: [...memories, ...(parts.extra ?? [])],
  });
  logContextBudget(out.report);
  return out;
}

/**
 * One structured log line per turn: the budget split, never content. The Edge
 * log is the turn telemetry this writes to; nothing here names a person.
 */
export function logContextBudget(report: ContextBudgetReport): void {
  console.info(
    JSON.stringify({
      event: 'phil_context_budget',
      ceiling: report.inputCeiling,
      outputReserve: report.outputReserve,
      toolResultReserve: report.toolResultReserve,
      available: report.available,
      used: report.usedTokens,
      required: report.requiredTokens,
      optional: report.optionalTokens,
      overBudget: report.overBudget,
      byKind: report.byKind,
      dropped: report.dropped.length,
      filtered: report.filtered.length,
    }),
  );
}
