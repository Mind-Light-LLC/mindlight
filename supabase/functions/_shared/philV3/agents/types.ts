/**
 * Phil sub-agents: the shared value shapes (Edge / Deno runtime).
 *
 * THE DECISION (Dishant, 2026-09-22). People talk to ONE Phil. Phil hands a job
 * to a named sub-agent ("Phil Grants", "Phil Auditor", "Phil Compliance"), each
 * with its own tools, prompt, budget and eval, and the answer says which agent
 * did the work. This layer is the shared half: a sub-agent is a tool whose
 * implementation is another aware loop (PHIL_PLANNING_AGENT_PROGRAM.md 2.8).
 *
 * A `SubAgentSpec` is DATA. It names the agent, writes the routing sentence the
 * parent model reads, carries the agent's own prompt, and lists by name the
 * tools it may use (and thereby owns; see toolOwnership.ts). It never constructs
 * a tool: the runner hands the nested loop only the tools in the parent turn's
 * pre-ownership pool whose names the spec lists, so a
 * spec can narrow what a sub-agent sees but can never widen it past the parent's
 * autonomy leash, its membership-verified context, or a kill switch.
 *
 * Pure types. No I/O, no `any`, no em dashes.
 */

import type { SkillTier } from '../skills/types.ts';
import type { RecordConsulted } from '../agent/recordsConsulted.ts';
import type {
  AgentActionTool,
  AgentReadTool,
  AwareTokenUsage,
  AwareTurnArgs,
  AwareTurnResult,
  AwareTurnStop,
  ReadToolContext,
  RetrievedSource,
} from '../agent/types.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import type { Provider } from '../providers/types.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { SubAgentCollector } from './subAgentCollector.ts';

/** The per-agent budget. Reads and stages are accounted independently, as in the parent. */
export interface SubAgentBudget {
  reads: number;
  actions: number;
}

/** One named sub-agent. Added by a later cell as `agents/<name>/spec.ts`. */
export interface SubAgentSpec {
  /** Stable machine id, lower snake case (`grants`). Keys telemetry and evals. */
  id: string;
  /** The name a person reads on the receipt (`Phil Grants`). Sentence case. */
  label: string;
  /** The tool name the parent model calls (`delegate_to_grants`). Must be unique. */
  toolName: string;
  /**
   * The routing surface: the ONLY thing the parent model reads when deciding to
   * hand off. Say what the agent is for, when to use it, when NOT to, and what
   * to pass in `request`. Written with the same care as a specialist tool
   * description, because it is one.
   */
  description: string;
  /** The agent's own identity preamble (who it is, whose workspace it serves). */
  identity: string;
  /** The agent's own task rules (cite-or-abstain framing, output shape). */
  taskRules: string;
  /** World-model read verbs and other plain read tools, by `capabilityName`. */
  readCapabilities: string[];
  /** Read-only specialist skills (contract names), offered as `specialist.<name>`. */
  specialistSkills: string[];
  /** commits_on_approve specialists (contract names), offered as `specialist.staged.<name>`. */
  stagedSkills: string[];
  /** Governed action capabilities (stage-only), by `capabilityName`. */
  actionCapabilities: string[];
  /** Model tier for the nested loop. */
  tier: SkillTier;
  budget: SubAgentBudget;
  /** Wall-clock budget for the nested loop, clamped by `SUBAGENT_DEADLINE_CAP_MS`. */
  deadlineMs: number;
  /**
   * When true, a finished nested loop that read nothing (no read tool call, no
   * record consulted) returns an honest abstain instead of the model text. For
   * agents whose every answer is a verdict or a figure about the organization's
   * own records (see toolEvidence.ts). Absent means false.
   */
  requiresToolEvidence?: boolean;
}

type EnvGetter = (key: string) => string | undefined;

/**
 * What the parent turn lends a sub-agent. Everything here was already built and
 * gated for the parent turn by the runner port; the sub-agent layer filters it,
 * it never rebuilds it.
 */
export interface SubAgentParentContext {
  provider: Provider;
  baseline: PerceiveSnapshot;
  readContext: ReadToolContext;
  /**
   * The parent's full read-tool pool (world-model verbs plus specialist tools),
   * BEFORE ownership removes the agents' tools from the parent's own offer.
   */
  readTools: readonly AgentReadTool[];
  /** The parent's action pool, ALREADY filtered by the autonomy leash, before ownership. */
  actionTools: readonly AgentActionTool[];
  groundingEnabled: boolean;
  nonprofitId: string;
  pageContext?: string | null;
  orgClock?: number | null;
  endUserId?: string;
  env?: EnvGetter;
  now?: () => number;
  /** Injectable loop (tests). Defaults to `runAwareTurn`. */
  runTurn?: (args: AwareTurnArgs) => Promise<AwareTurnResult>;
}

/** Why a sub-agent run ended: the loop's own stop, or `error` when it threw. */
export type SubAgentStop = AwareTurnStop | 'error';

/** One completed (or failed) delegation, as the collector keeps it. */
export interface SubAgentRun {
  agent: string;
  label: string;
  text: string;
  stop: SubAgentStop;
  toolsCalled: string[];
  recordsConsulted: RecordConsulted[];
  stagedActions: TaskActionV1[];
  /** Every source the nested loop retrieved; the delegate tool hands the cited ones up. */
  retrieved: RetrievedSource[];
  /** Nested usage, for per-agent cost. Already inside the turn meter; never re-added. */
  usage: AwareTokenUsage | null;
  modelId: string | null;
  /**
   * Set when the runner replaced the model text with an honest abstain:
   * `no_tool_evidence` means the spec requires tool evidence and the nested loop
   * read nothing. Absent on every other run.
   */
  abstained?: 'no_tool_evidence';
}

/** The attribution the envelope carries on `meta.subAgent`. */
export interface SubAgentAttribution {
  agent: string;
  label: string;
  toolsCalled: string[];
  recordsConsulted: RecordConsulted[];
  stop: SubAgentStop;
}

/**
 * What the assist skill hands the runner port so it can offer delegate tools:
 * the per-turn collector it will fold after the loop, and optionally the specs
 * (tests inject a fixture; production reads `SUB_AGENTS`).
 */
export interface SubAgentRunnerInput {
  collector: SubAgentCollector;
  specs?: readonly SubAgentSpec[];
}
