import { serializeToolResultForAnthropic } from '../../../philLlmToolFormat.ts';
import type {
  ProviderToolCall,
  ProviderToolResult,
  ProviderToolTurn,
} from '../../providers/types.ts';
import { hasActionsLeft, hasReadsLeft, spendAction, spendRead } from '../budget.ts';
import { recordsFromPayload } from '../clarifyGrounding.ts';
import { pushRecordConsulted } from '../recordsConsulted.ts';
import { boundToolResult, compactToolPayload, type ToolResultBudget } from '../toolResultBudget.ts';
import type { AgentActionTool, AgentReadTool, ReadToolResult } from '../types.ts';
import { recordStagedWorkItem } from '../workItemBridge.ts';
import { SEND_TO_USER_TOOL_NAME } from '../../sendToUser/mod.ts';
import { CONNECT_INTEGRATION_TOOL_NAME } from '../connectorSetupTool.ts';
import {
  buildStreamingDeliveryBeats,
  isConsecutiveNearDuplicateBeat,
  mergeDropStats,
  mergeDuplicateDelivery,
  splitMultiTopicBeatText,
} from '../../../phil/deliveryBeats.ts';
import { ASK_CLARIFYING_QUESTIONS_TOOL_NAME } from './clarify.ts';
import {
  ACTION_BUDGET_EXHAUSTED_NOTE,
  BUDGET_EXHAUSTED_NOTE,
  MAX_DEADLINE_EXTENSION_MS,
  UNKNOWN_TOOL_NOTE,
} from './guidance.ts';
import { executeSendToUserCall, isExplicitSendContinue } from './sendToUserTurn.ts';
import { LOAD_TOOLS_TOOL_NAME } from '../../toolPacks/packs.ts';
import { applyLoadTools, buildTurnTools } from '../../toolPacks/turnTools.ts';
import type { AwareTurnInput, AwareTurnState } from './turnState.ts';

/**
 * Find the read tool for a tool-call name; null when the model named an unknown
 * tool. Matches on `tool.name` FIRST because that is the name the provider
 * request advertises (the model can only ever call back what it was shown);
 * `capabilityName` is kept as a fallback for the built-ins where the two are
 * identical. Matching capabilityName ONLY silently orphaned every specialist
 * tool (tool.name `stage_mission_edit` vs capabilityName
 * `specialist.staged.mission_edit`): the model's calls fed back as
 * unknown-tool notes and it worked around them, which read as low adoption
 * until the offered-vs-called telemetry exposed the gap (2026-07-16).
 */
export function readToolFor(name: string, tools: AgentReadTool[]): AgentReadTool | null {
  return tools.find((t) => t.tool.name === name || t.capabilityName === name) ?? null;
}

/** Find the action tool for a tool-call name; null when not an offered action tool. */
export function actionToolFor(name: string, tools: AgentActionTool[]): AgentActionTool | null {
  return tools.find((t) => t.tool.name === name || t.capabilityName === name) ?? null;
}

/**
 * Build a `tool_result` history entry from a serializable payload, bounded against the
 * turn's context budget when one is supplied. The bound lives here because this is the
 * single point where a tool payload becomes context that every LATER round re-sends;
 * capping it anywhere downstream would bound one request instead of the whole turn.
 */
export function toolResultTurn(
  toolUseId: string,
  payload: Record<string, unknown>,
  isError: boolean,
  contextBudget?: ToolResultBudget,
): ProviderToolTurn {
  const compacted = compactToolPayload(payload) as Record<string, unknown>;
  const serialized = serializeToolResultForAnthropic(compacted);
  const result: ProviderToolResult = {
    toolUseId,
    content: contextBudget ? boundToolResult(serialized, contextBudget).content : serialized,
    isError,
  };
  return { kind: 'tool_result', result };
}

/**
 * Build a `tool_result` history entry from a bounded note string. Deliberately spends
 * NO context budget: these notes are short fixed strings the loop itself authors (a
 * refused read, a spent action budget), and clipping the sentence that tells the model
 * to stop asking would be the one truncation guaranteed to cost a round.
 */
export function noteResultTurn(toolUseId: string, note: string): ProviderToolTurn {
  return toolResultTurn(toolUseId, { note }, false);
}

/** A read the round ran ahead of the dispatch: its result and how long it took. */
export interface PrefetchedRead {
  readonly result: ReadToolResult;
  readonly elapsedMs: number;
}

/**
 * Run the round's affordable reads concurrently, ahead of {@link dispatchToolCalls},
 * keyed by tool-call id. A read that throws is simply absent from the map.
 */
export async function prefetchReads(
  args: AwareTurnInput,
  turn: AwareTurnState,
  calls: ProviderToolCall[],
): Promise<Map<string, PrefetchedRead>> {
  const { budget, clarifyEnabled } = turn;
  // PRE-EXECUTE this round's independent READS concurrently.
  //
  // Parallel tool use is ON by default (`areParallelReadsEnabled`), so the model
  // may emit several calls in one round. The dispatch below must stay sequential:
  // it pairs each call with its own `tool_result` in the model's order, which is
  // what the Anthropic tool protocol requires, and it threads budget, history and
  // the deadline as sequential state. But it also AWAITED each read in turn, so N
  // reads cost the SUM of their latencies when they could cost the MAX. Nothing
  // about a read needs the previous read's answer: each is an RLS-scoped lookup
  // against `readContext`, with no cross-call state.
  //
  // So the reads are run together HERE and consumed from the map below. The
  // sequential walk is untouched in shape, order, budget accounting and events.
  //
  // ACTIONS ARE DELIBERATELY EXCLUDED. A stage writes an approval row and its
  // order carries meaning (create an event, then stage its outreach), so actions
  // keep running one at a time in the dispatch.
  //
  // Only the reads this round's budget can actually afford are prefetched, in the
  // model's own order, so a prefetch can never buy a read the budget would have
  // refused. `allSettled` means a read that throws is simply absent from the map
  // and the dispatch runs it again on its own error path; reads are idempotent
  // lookups, so the retry is harmless. Nothing here runs when the round holds one
  // read or none, which is every turn under `PHIL_PARALLEL_READS_DISABLED=1`.
  const prefetched = new Map<string, { result: ReadToolResult; elapsedMs: number }>();
  if (budget.readsLeft > 0) {
    const affordable: Array<{ call: ProviderToolCall; tool: AgentReadTool }> = [];
    for (const call of calls) {
      if (clarifyEnabled && call.name === ASK_CLARIFYING_QUESTIONS_TOOL_NAME) continue;
      if (turn.sendToUserGateEnabled && call.name === SEND_TO_USER_TOOL_NAME) continue;
      if (turn.toolPackState && call.name === LOAD_TOOLS_TOOL_NAME) continue;
      if (affordable.length >= budget.readsLeft) break;
      const candidate = readToolFor(call.name, args.readTools);
      if (candidate) affordable.push({ call, tool: candidate });
    }
    if (affordable.length > 1) {
      const settled = await Promise.allSettled(
        affordable.map(async ({ call, tool }) => {
          const startedAt = Date.now();
          const result = await tool.run(call.args, args.readContext);
          return { id: call.id, result, elapsedMs: Date.now() - startedAt };
        }),
      );
      for (const outcome of settled) {
        if (outcome.status === 'fulfilled') {
          prefetched.set(outcome.value.id, {
            result: outcome.value.result,
            elapsedMs: outcome.value.elapsedMs,
          });
        }
      }
    }
  }
  return prefetched;
}

/**
 * Pair every tool call of the round with its own tool_result, in the model's order:
 * reads execute (consuming the prefetch), actions STAGE, and a refused clarify call or
 * an unknown tool gets its note. Advances the turn's spend and accumulators as it goes.
 */
export async function dispatchToolCalls(
  args: AwareTurnInput,
  turn: AwareTurnState,
  calls: ProviderToolCall[],
  prefetched: ReadonlyMap<string, PrefetchedRead>,
  clarifyNote: string,
): Promise<void> {
  const { actionTools, clarifyEnabled, clarifyGroundingEnabled, contextBudget, history } = turn;
  const { observedClock, readRecords, recordsConsulted, retrieved, stagedActions } = turn;
  // prettier-ignore
  const hasNonSendToolCall = turn.sendToUserGateEnabled && calls.some((c) => c.name !== SEND_TO_USER_TOOL_NAME && c.name !== CONNECT_INTEGRATION_TOOL_NAME);
  let sendSucceededThisRound = false;
  let sendExplicitContinueThisRound = false;
  let sendAddedBeatThisRound = false;
  // Process every tool call the model emitted this round. With the default no-parallel
  // posture there is exactly one; when a caller opts into parallel tool use the model
  // may emit several, and each is paired with its OWN tool_result here (reads execute,
  // actions stage) so the Anthropic tool_use / tool_result pairing stays valid.
  for (const call of calls) {
    // An ask_clarifying_questions call the loop refused: either nothing parsed
    // (INVALID_CLARIFY_NOTE) or the grounding gate bounced it (GENERIC_CLARIFY_NOTE,
    // once per turn). Either way the note goes back and the model asks again or
    // answers directly. `clarifyNote` was chosen for THIS round's call by the caller.
    if (clarifyEnabled && call.name === ASK_CLARIFYING_QUESTIONS_TOOL_NAME) {
      history.push(noteResultTurn(call.id, clarifyNote));
      continue;
    }
    if (turn.toolPackState && call.name === LOAD_TOOLS_TOOL_NAME) {
      args.onToolEvent?.({
        phase: 'start',
        toolName: call.name,
        index: turn.toolCallsMade,
      });
      const startedAt = Date.now();
      const beforeTools = new Set(
        buildTurnTools(turn.toolPackState, turn.offeredTools).tools.map((t) => t.name),
      );
      const outcome = applyLoadTools(turn.toolPackState, call.args);
      let payload: Record<string, unknown>;
      if (outcome.ok) {
        turn.toolPackState = outcome.state;
        const nextTurnTools = buildTurnTools(turn.toolPackState, turn.offeredTools);
        const unlockedTools = nextTurnTools.tools
          .map((t) => t.name)
          .filter((name) => !beforeTools.has(name));
        payload = {
          ok: true,
          addedPacks: [...outcome.addedPacks],
          loadedPacks: [...nextTurnTools.loaded],
          unlockedTools,
        };
      } else {
        payload = {
          ok: false,
          error: outcome.error,
          loadedPacks: [...turn.toolPackState.loaded],
        };
      }
      history.push(toolResultTurn(call.id, payload, !outcome.ok, contextBudget));
      args.onToolEvent?.({
        phase: 'end',
        toolName: call.name,
        index: turn.toolCallsMade,
        ok: outcome.ok,
        durationMs: Date.now() - startedAt,
      });
      turn.toolCallsMade += 1;
      continue;
    }
    if (turn.sendToUserGateEnabled && call.name === SEND_TO_USER_TOOL_NAME) {
      args.onToolEvent?.({
        phase: 'start',
        toolName: call.name,
        index: turn.toolCallsMade,
      });
      const startedAt = Date.now();
      const sendOutcome = await executeSendToUserCall(call.args, {
        retrieved,
        stagedActions,
        route: args.sendToUserRoute,
        hasPriorDeliveries: turn.sendToUserDeliveries.length > 0,
      });
      if (sendOutcome.ok) {
        sendSucceededThisRound = true;
        if (isExplicitSendContinue(call.args)) sendExplicitContinueThisRound = true;
        if (!sendOutcome.skipped) {
          for (const item of sendOutcome.deliveries ?? [sendOutcome.delivery]) {
            const prev = turn.sendToUserDeliveries[turn.sendToUserDeliveries.length - 1];
            if (prev && isConsecutiveNearDuplicateBeat(prev, item)) {
              const merged = mergeDuplicateDelivery(prev, item);
              turn.sendToUserDeliveries[turn.sendToUserDeliveries.length - 1] = {
                ...prev,
                ...item,
                message: {
                  ...prev.message,
                  ...item.message,
                  ...merged.message,
                  blocks: [...merged.message.blocks],
                  channels: item.message.channels ?? prev.message.channels,
                  choices: item.message.choices ?? prev.message.choices,
                  secureInput: item.message.secureInput ?? prev.message.secureInput,
                  endsTurn: item.message.endsTurn || prev.message.endsTurn,
                },
                plan:
                  item.message.expects !== 'none' || prev.message.expects === 'none'
                    ? item.plan
                    : prev.plan,
                citations: [...merged.citations],
                dropped: mergeDropStats(prev.dropped, item.dropped),
              };
              continue;
            }
            const startBeatIndex = turn.sendToUserDeliveries.reduce(
              (sum, d) => sum + Math.max(1, splitMultiTopicBeatText(d.message.text).length),
              0,
            );
            turn.sendToUserDeliveries.push(item);
            sendAddedBeatThisRound = true;
            for (const beat of buildStreamingDeliveryBeats(item, startBeatIndex)) {
              args.onBeat?.(beat);
            }
          }
        }
        if (sendOutcome.endsTurn) turn.sendToUserStopPending = true;
      }
      history.push(toolResultTurn(call.id, sendOutcome.payload, !sendOutcome.ok, contextBudget));
      args.onToolEvent?.({
        phase: 'end',
        toolName: call.name,
        index: turn.toolCallsMade,
        ok: sendOutcome.ok,
        durationMs: Date.now() - startedAt,
      });
      turn.toolCallsMade += 1;
      continue;
    }
    const tool = readToolFor(call.name, args.readTools);
    // An action tool is only considered when the name is not a read tool (read tools
    // take precedence; capability names are disjoint by construction).
    const actionTool = tool ? null : actionToolFor(call.name, actionTools);

    if (tool) {
      if (!hasReadsLeft(turn.budget)) {
        // Read budget spent: refuse the read, answer with what we have.
        history.push(noteResultTurn(call.id, BUDGET_EXHAUSTED_NOTE));
      } else {
        // Emit a live start event, run the tool, then a live end event with the
        // outcome + elapsed time, so the chat stream can surface the real ReAct
        // step as it happens. The index is the 0-based position of this call.
        args.onToolEvent?.({
          phase: 'start',
          toolName: call.name,
          index: turn.toolCallsMade,
        });
        // Consume the concurrent prefetch when this call was part of it; fall back
        // to running it here when it was not (single-read round, budget edge, or a
        // prefetch that threw). Identical result either way.
        const ready = prefetched.get(call.id);
        const startedAt = Date.now();
        const r = ready ? ready.result : await tool.run(call.args, args.readContext);
        const elapsedMs = ready ? ready.elapsedMs : Date.now() - startedAt;
        retrieved.push(...r.retrieved);
        pushRecordConsulted(recordsConsulted, call.name, r.payload, r.ok);
        if (clarifyGroundingEnabled) readRecords.push(...recordsFromPayload(r.payload));
        turn.budget = spendRead(turn.budget);
        history.push(toolResultTurn(call.id, r.payload, !r.ok, contextBudget));
        // Credit a DECLARED-slow tool's own latency back to the turn deadline, so
        // the round that reads its result is not the round the clock kills. Bounded
        // three ways: by what the tool actually took, by its declared `slowMs`, and
        // by what remains of this turn's total extension allowance. A tool with no
        // `slowMs` leaves the deadline untouched, which is every tool but live web
        // retrieval today.
        if (typeof tool.slowMs === 'number' && typeof turn.wallClockDeadlineMs === 'number') {
          const credit = Math.max(
            0,
            Math.min(elapsedMs, tool.slowMs, MAX_DEADLINE_EXTENSION_MS - turn.deadlineExtendedMs),
          );
          turn.wallClockDeadlineMs += credit;
          turn.deadlineExtendedMs += credit;
        }
        args.onToolEvent?.({
          phase: 'end',
          toolName: call.name,
          index: turn.toolCallsMade,
          ok: r.ok,
          durationMs: elapsedMs,
        });
        turn.toolCallsMade += 1;
      }
    } else if (actionTool) {
      if (!hasActionsLeft(turn.budget)) {
        // Action budget spent: refuse the stage, instruct the model to wrap up.
        history.push(noteResultTurn(call.id, ACTION_BUDGET_EXHAUSTED_NOTE));
      } else {
        // STAGE the governed action for human approval. This NEVER executes a write to
        // nonprofit data: `stage` builds a `TaskActionV1` (and, in production, persists
        // an approval row) and returns a bounded "staged" result. The same live tool
        // events surface the step as it happens.
        args.onToolEvent?.({
          phase: 'start',
          toolName: call.name,
          index: turn.toolCallsMade,
        });
        const startedAt = Date.now();
        const staged = await actionTool.stage(call.args, args.readContext);
        if (staged.ok && staged.action) {
          stagedActions.push(staged.action);
          // BRIDGE the staged action into the approval channel a human already
          // trusts: a `commits_on_approve` proposal also becomes a pending
          // `phil_work_items` row, so a decision Phil makes in chat lands in the
          // "Needs you" inbox instead of dead-ending on the envelope (which
          // nothing reads without the dark client flag). This RECORDS a proposal;
          // it still executes NOTHING. `read_only` stages (navigate_user) are
          // skipped inside the bridge, and the call is fail-soft by construction,
          // so it can never break a turn. See `workItemBridge.ts` for the field map.
          //
          // HEADLESS OPT-OUT. A caller that stages its OWN work items after the
          // turn (`runPhilHeadless` + `headlessStaging.ts` + `runBundle.ts`,
          // 2026-10-13 "one approval per scheduled task run") passes
          // `recordWorkItems: false`. Without the opt-out, the loop writes one
          // pending row per action with `capability_key = action.target` and a
          // `stagedActionDedupeKey`, while the headless staging layer then writes
          // a SEPARATE bundle row keyed on `phil_task_run_bundle` and a
          // `runBundleDedupeKey`. The two dedupe keys are disjoint by
          // construction, so neither write can dedupe against the other, and a
          // multi-action headless run stacks N per-action rows plus one bundle
          // (N+1 approval cards). The opt-out makes the headless staging layer
          // the only writer, while the accumulated `stagedActions` still flow to
          // `AwareTurnResult.stagedActions` for the envelope channel and the
          // model still receives the same staged tool_result. Absent / `true`
          // keeps the chat path byte-identical.
          if (args.recordWorkItems !== false) {
            await recordStagedWorkItem(staged.action, {
              capabilityContext: args.readContext.capabilityContext,
              userMessage: args.message,
              // The turn-start clock (a lower bound on what this proposal
              // reflects), so the approver can be shown what landed after Phil
              // looked. See docs/engineering/ADR_ORG_CLOCK.md, section 4.1.
              observedClock,
            });
          }
        }
        turn.budget = spendAction(turn.budget);
        history.push(toolResultTurn(call.id, staged.payload, !staged.ok, contextBudget));
        args.onToolEvent?.({
          phase: 'end',
          toolName: call.name,
          index: turn.toolCallsMade,
          ok: staged.ok,
          durationMs: Date.now() - startedAt,
        });
        turn.toolCallsMade += 1;
      }
    } else {
      history.push(noteResultTurn(call.id, UNKNOWN_TOOL_NOTE));
    }
  }
  if (
    turn.sendToUserGateEnabled &&
    sendSucceededThisRound &&
    !hasNonSendToolCall &&
    (!sendExplicitContinueThisRound || !sendAddedBeatThisRound)
  ) {
    turn.sendToUserStopPending = true;
  }
}
