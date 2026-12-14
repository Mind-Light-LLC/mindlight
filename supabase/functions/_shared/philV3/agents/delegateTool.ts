/**
 * The delegate tool: how the parent Phil hands a job to a named sub-agent.
 *
 * To the parent loop a sub-agent is one more `AgentReadTool`. Its schema is the
 * spec's `toolName` and hand-written `description` (the routing surface), its
 * input is `{ request }`, and its `run` drives a nested aware loop through
 * `runSubAgentTurn`. The result goes back the way every read does:
 *   - `payload`: the agent's text, who it was, and how it stopped, bounded;
 *   - `retrieved`: every CITED source the nested loop fetched, so the parent's
 *     cite-or-strip resolves a claim the sub-agent grounded exactly as if the
 *     parent had read it itself.
 * Staged actions, reads, tools and attribution go to the per-turn collector.
 *
 * `slowMs` is declared as the spec's clamped deadline, so the parent's 45 s
 * clock credits the nested loop's time back instead of killing the round that
 * would read its answer (see `AgentReadTool.slowMs`).
 *
 * FLAG: `PHIL_SUBAGENTS_ENABLED`, DEFAULT OFF. Only `1` / `true` enables it.
 * Off (or no specs) returns [] and the parent turn is byte-identical.
 * No `any`, no em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import type { AgentReadTool, ReadToolResult, RetrievedSource } from '../agent/types.ts';
import type { SubAgentCollector } from './subAgentCollector.ts';
import { runSubAgentTurn, subAgentDeadlineMs } from './runSubAgent.ts';
import type { SubAgentParentContext, SubAgentSpec } from './types.ts';

/** The sub-agent switch (DEFAULT OFF). */
export const PHIL_SUBAGENTS_FLAG = 'PHIL_SUBAGENTS_ENABLED' as const;

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_SUBAGENTS_FLAG = PHIL_SUBAGENTS_FLAG;
const LEGACY_SUBAGENTS_FLAG = 'PHIL_V3_SUBAGENTS_ENABLED' as const;

type EnvGetter = (key: string) => string | undefined;

/** Whether delegate tools are offered at all. Only `1` / `true` turns them on. */
export function areSubAgentsEnabled(env: EnvGetter = Deno.env.get): boolean {
  const isOn = (value: string | undefined): boolean => {
    const normalized = value?.trim().toLowerCase();
    return normalized === '1' || normalized === 'true';
  };
  return isOn(env(PHIL_SUBAGENTS_FLAG)) || isOn(env(LEGACY_SUBAGENTS_FLAG));
}

/** Bounded sub-agent text fed back to the parent model. */
const DELEGATE_TEXT_MAX = 6000;
/** Bounded request handed to the sub-agent. */
const REQUEST_MAX = 2000;
/** Bounded count of cited sources handed up per delegation. */
const RETRIEVED_MAX = 120;

function bounded(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * The schema the parent model reads for one agent: the spec's tool name and its
 * hand-written description. Exported so the decision eval offers the SAME
 * routing surface production does, with stubbed execution.
 */
export function delegateSchema(spec: SubAgentSpec): ProviderTool {
  return {
    name: spec.toolName,
    description: spec.description,
    inputSchema: {
      type: 'object',
      properties: {
        request: {
          type: 'string',
          description:
            `The job for ${spec.label}, in plain language, carrying every detail from ` +
            'the conversation it needs (names, amounts, dates, what the result is for).',
        },
      },
      required: ['request'],
    },
  };
}

function readRequest(args: Record<string, unknown>): string {
  const value = args.request;
  return typeof value === 'string' ? bounded(value, REQUEST_MAX) : '';
}

function citedSources(sources: readonly RetrievedSource[]): RetrievedSource[] {
  return sources.filter((source) => source.citation !== null).slice(0, RETRIEVED_MAX);
}

/** Wrap ONE sub-agent spec as a delegate tool for the parent loop. */
export function createDelegateTool(
  spec: SubAgentSpec,
  parent: SubAgentParentContext,
  collector: SubAgentCollector,
): AgentReadTool {
  return {
    tool: delegateSchema(spec),
    capabilityName: `subagent.${spec.id}`,
    slowMs: subAgentDeadlineMs(spec),
    async run(args: Record<string, unknown>): Promise<ReadToolResult> {
      const request = readRequest(args);
      if (request.length === 0) {
        return {
          ok: false,
          payload: { agent: spec.label, error: 'say what the job is in `request`' },
          retrieved: [],
        };
      }
      const run = await runSubAgentTurn(spec, parent, request);
      const { stagedAccepted } = collector.record(run);
      const finished = run.stop === 'final' || run.stop === 'budget_finalized';
      if (!finished) {
        return {
          ok: false,
          payload: { agent: spec.label, stop: run.stop, error: 'the agent could not finish' },
          retrieved: [],
        };
      }
      return {
        ok: true,
        payload: {
          agent: spec.label,
          stop: run.stop,
          text: bounded(run.text, DELEGATE_TEXT_MAX),
          // The agent read nothing, so its text is an honest abstain: relay it, never a guess.
          ...(run.abstained ? { abstained: run.abstained } : {}),
          ...(run.stagedActions.length > 0
            ? stagedAccepted
              ? { staged: run.stagedActions.length, awaiting: 'user approval' }
              : {
                  staged: 0,
                  note: 'another agent already staged work this turn; nothing new was staged',
                }
            : {}),
        },
        retrieved: citedSources(run.retrieved),
      };
    },
  };
}

/**
 * The delegate tool set for one parent turn. Flag-gated (DEFAULT OFF), then
 * one tool per spec, in registry order. A spec whose `toolName` repeats an
 * earlier one is skipped rather than offered twice.
 */
export function createDelegateTools(
  specs: readonly SubAgentSpec[],
  parent: SubAgentParentContext,
  collector: SubAgentCollector,
  env: EnvGetter = Deno.env.get,
): AgentReadTool[] {
  if (!areSubAgentsEnabled(env) || specs.length === 0) return [];
  const seen = new Set<string>();
  const out: AgentReadTool[] = [];
  for (const spec of specs) {
    if (seen.has(spec.toolName)) continue;
    seen.add(spec.toolName);
    out.push(createDelegateTool(spec, parent, collector));
  }
  return out;
}
