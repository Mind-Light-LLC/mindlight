/**
 * Staging: an outside agent proposes a change, and a person in the organization
 * decides. MCP-02, bounded by Dishant's 2026-10-06 decision ("read + stage").
 *
 * NOTHING HERE EXECUTES. A stage tool builds the same `commits_on_approve`
 * TaskAction Phil's own action tools build (`buildStagedTaskAction`) and hands it
 * to the same bridge (`recordStagedWorkItem`), which writes one
 * `pending_approval` row to `phil_work_items` for a named approver and nothing
 * else. The approver approves or rejects it in Needs you; the existing
 * `assistantActions` path runs it only after that.
 *
 * WHICH VERBS. An allowlist, checked when the module loads. Every entry must be a
 * workspace write outside the donor domain that an approved work item can
 * actually run: an `assistant_action` (the browser runs it after approval), or an
 * `edge_action` on `EDGE_RUNNABLE_ACTIONS` (phil-ops `work-item-run` runs it as
 * the approver, MCP-02b). `propose_org_memory` is the exception: it records a
 * `candidate` memory at stage time so the proposed fact appears under Pending
 * review in Memory and files, where a person approves or dismisses it without
 * the capability ever running through a work-item runner. Any other executor
 * would be approved and then do nothing, the dead end the Discovery toggles
 * already show in the inbox. `grant_submit` is the one edge action here; it also
 * refuses unless the application itself was approved through `grant_approve`,
 * so an agent can propose a submission but never stand in for that first approval.
 *
 * No `any`. No em dashes.
 */

import { CAPABILITY_CATALOG } from '../../_shared/world-model/registry/catalog.ts';
import type {
  Capability,
  CapabilityContext,
  CapabilityResult,
  SupabaseClient as RegistrySupabaseClient,
} from '../../_shared/world-model/registry/types.ts';
import { validateInput } from '../../_shared/world-model/registry/validateInput.ts';
import {
  type McpToolDefinition,
  toMcpToolDefinitions,
} from '../../_shared/world-model/adapters/mcp.ts';
import { resolveSurfaceExecutor } from '../../_shared/platform/surfaceRegistry.ts';
import { buildStagedTaskAction } from '../../_shared/philV3/agent/actionTools.ts';
import { EDGE_RUNNABLE_ACTIONS } from '../../_shared/philWorkItemRun.ts';
import type { TaskActionV1 } from '../../_shared/lam/lamTaskActionTypes.ts';
import type {
  StagedProposer,
  WorkItemBridgeContext,
  WorkItemBridgeOutcome,
} from '../../_shared/philV3/agent/workItemBridge.ts';
import type { McpCaller } from './caller.ts';
import { MCP_MEMORY_STAGE_CAPABILITIES, recordCandidateOrgMemory } from './memoryTools.ts';

const DEFAULT_STAGE_CATALOG: readonly Capability[] = [
  ...CAPABILITY_CATALOG,
  ...MCP_MEMORY_STAGE_CAPABILITIES,
];

export const MCP_V1_STAGE_CAPABILITIES = [
  'grant-create',
  'grant-save-to-workspace',
  'program-create',
  'grant_submit',
  'propose_org_memory',
] as const;

/** The argument the agent must add: why it proposes this, in the asker's words. */
export const REASON_ARG = 'reason_for_approver';
const MAX_REASON = 600;

const STAGE_PREFIX =
  'Proposes this change for a person to approve in Mind Light. Nothing runs until a ' +
  'named approver approves it in Needs you. Say why in reason_for_approver. ';

export type ToolAnnotations = {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
};

export type ServedToolDefinition = McpToolDefinition & { annotations: ToolAnnotations };

/** Resolve the stage allowlist, or throw naming the entry that cannot be staged honestly. */
export function resolveStageAllowlist(
  names: readonly string[] = MCP_V1_STAGE_CAPABILITIES,
  catalog: readonly Capability[] = DEFAULT_STAGE_CATALOG,
): Capability[] {
  return names.map((name) => {
    const cap = catalog.find((c) => c.name === name);
    if (!cap) throw new Error(`MCP stage list names '${name}', which is not in the catalog`);
    if (cap.access !== 'write') throw new Error(`'${name}' does not write; it is not stageable`);
    if (cap.scope !== 'workspace') throw new Error(`'${name}' is not a workspace capability`);
    if (cap.domain === 'donors') throw new Error(`'${name}' is donor data, which v1 excludes`);
    const executor = resolveSurfaceExecutor(name);
    const serverRunnable =
      executor === 'edge_action' && (EDGE_RUNNABLE_ACTIONS as readonly string[]).includes(name);
    const candidateMemoryRunnable = name === 'propose_org_memory';
    if (executor !== 'assistant_action' && !serverRunnable && !candidateMemoryRunnable) {
      throw new Error(
        `'${name}' runs through '${executor ?? 'nothing'}', so an approved proposal could not run`,
      );
    }
    if (REASON_ARG in cap.input.properties) {
      throw new Error(`'${name}' already declares ${REASON_ARG}`);
    }
    return cap;
  });
}

let cached: {
  capabilities: ReadonlyMap<string, Capability>;
  definitions: ServedToolDefinition[];
} | null = null;

/** The stage tools, built once per isolate. */
export function stageTools() {
  if (cached) return cached;
  const caps = resolveStageAllowlist();
  const definitions = toMcpToolDefinitions(caps).map((tool): ServedToolDefinition => ({
    ...tool,
    description: `${STAGE_PREFIX}${tool.description}`,
    inputSchema: {
      ...tool.inputSchema,
      properties: {
        ...tool.inputSchema.properties,
        [REASON_ARG]: {
          type: 'string',
          description:
            'One or two sentences the approver will read first: what was asked, and why this change.',
        },
      },
      required: [...(tool.inputSchema.required ?? []), REASON_ARG],
    },
    outputSchema: {
      type: 'object',
      description: 'The staged proposal: its work item id and that it waits for approval.',
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  }));
  cached = { capabilities: new Map(caps.map((c) => [c.name, c])), definitions };
  return cached;
}

/** Writes the work item. Injected so tests never touch a database. */
export type RecordStaged = (
  action: TaskActionV1,
  ctx: WorkItemBridgeContext,
) => Promise<WorkItemBridgeOutcome>;

/** A client name safe to show an approver: printable, short, or nothing. */
export function clientLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw
    .replace(/[^\p{L}\p{N} .,_()-]/gu, '')
    .trim()
    .slice(0, 60);
  return clean.length > 0 ? clean : null;
}

/** Reads the name an admin gave the key. Injected so tests never touch a database. */
export type ReadKeyName = (ctx: CapabilityContext, keyRowId: string) => Promise<string | null>;

const MAX_KEY_NAME = 80;

/** A key name safe to stamp: one line, no control characters, bounded, or nothing. */
export function keyNameLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_KEY_NAME);
  return clean.length > 0 ? clean : null;
}

/**
 * The key's admin-given name, from its own row, scoped to the key's own
 * organization. The handler hands this module the key's id, not its row, so
 * the name is read here. Fails soft to null: a missing name costs the label on
 * the Tasks row ("an outside agent"), never the proposal.
 */
export async function readKeyName(
  ctx: CapabilityContext,
  keyRowId: string,
): Promise<string | null> {
  if (!ctx.nonprofitId) return null;
  try {
    const result = await ctx.db
      .from('nonprofit_phil_api_keys')
      .select('name')
      .eq('id', keyRowId)
      .eq('nonprofit_id', ctx.nonprofitId)
      .limit(1);
    if (result.error || !Array.isArray(result.data)) return null;
    const row: unknown = result.data[0];
    if (row === null || typeof row !== 'object') return null;
    return keyNameLabel((row as { name?: unknown }).name);
  } catch {
    return null;
  }
}

export const MCP_STAGE_WAKE_ACTORS = ['OrgMonitorActor', 'StandingTaskActor'] as const;
export type McpStageWakeActor = (typeof MCP_STAGE_WAKE_ACTORS)[number];

export type ProposalStagedWakeEvent = {
  nonprofitId: string;
  workItemId: string;
  dedupeKey: string;
  duplicate: boolean;
  capabilityName: string;
  callerKind: 'api_key' | 'oauth';
  principalId: string;
  actsForUserId: string | null;
  traceOrigin: string;
  oauthClientId?: string;
  oauthGrantId?: string;
  clientLabel: string | null;
  targetActors: readonly McpStageWakeActor[];
  stagedAt: string;
};

/** Optional fail-soft hook fired after a pending_approval work item is staged. */
export type OnProposalStaged = (event: ProposalStagedWakeEvent) => Promise<void> | void;

export type StageProposalOptions = {
  onProposalStaged?: OnProposalStaged;
  now?: () => Date;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deterministic principal identifier for an external MCP caller. */
export function mcpStagePrincipalId(caller: McpCaller): string {
  if (caller.kind === 'api_key') return caller.keyRowId.trim();
  return caller.createdBy.trim() || caller.grantId.trim();
}

/** Deterministic trace.origin value (`mcp:<callerKind>:<principalId>`). */
export function mcpStageTraceOrigin(caller: McpCaller): string {
  return `mcp:${caller.kind}:${mcpStagePrincipalId(caller)}`;
}

export function buildMcpStageTraceExtras(
  caller: McpCaller,
  client: string | null,
): Record<string, unknown> {
  const principalId = mcpStagePrincipalId(caller);
  const origin = `mcp:${caller.kind}:${principalId}`;
  const oauth =
    caller.kind === 'oauth' ? { oauthClientId: caller.clientId, oauthGrantId: caller.grantId } : {};
  return {
    origin,
    callerKind: caller.kind,
    principalId,
    ...oauth,
    ...(client ? { clientLabel: client } : {}),
    actorWake: {
      targets: [...MCP_STAGE_WAKE_ACTORS],
      origin,
      ...(caller.kind === 'oauth' ? { oauthClientId: caller.clientId } : {}),
    },
  };
}

function withEnrichedWorkItemTrace(
  db: RegistrySupabaseClient,
  extraTrace: Record<string, unknown>,
): RegistrySupabaseClient {
  if (!db || typeof db.from !== 'function') return db;
  return {
    ...db,
    from(table: string) {
      const target = db.from(table);
      if (table !== 'phil_work_items' || typeof target.insert !== 'function') return target;
      const enrich = (row: Record<string, unknown>): Record<string, unknown> => ({
        ...row,
        trace: { ...(isRecord(row.trace) ? row.trace : {}), ...extraTrace },
      });
      return {
        ...target,
        insert(values: Record<string, unknown> | Record<string, unknown>[]) {
          const next = Array.isArray(values) ? values.map(enrich) : enrich(values);
          return target.insert(next as Record<string, unknown>);
        },
      };
    },
  };
}

/** Optional fail-soft HTTP wake notifier for OrgMonitorActor / StandingTaskActor. */
export function createFailSoftActorWakeNotifier(
  config: {
    url?: string;
    secret?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {},
): OnProposalStaged {
  const endpoint = (config.url ?? '').trim();
  const secret = (config.secret ?? '').trim();
  const fetchFn = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 1500;
  return async (event) => {
    if (!endpoint) return;
    try {
      await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(secret ? { authorization: `Bearer ${secret}` } : {}),
        },
        body: JSON.stringify({
          kind: 'mcp.proposal_staged',
          targets: [...event.targetActors],
          event,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      // Fail-soft by contract: the pending_approval work item already stands.
    }
  };
}

/**
 * Stage one proposal. Validates capability arguments first and never executes
 * writes directly: always writes a `pending_approval` row to `phil_work_items`.
 */
export async function stageProposal(
  cap: Capability,
  rawArgs: Record<string, unknown>,
  ctx: CapabilityContext,
  callerOrKey: string | McpCaller,
  client: string | null,
  record: RecordStaged,
  readName: ReadKeyName = readKeyName,
  options?: StageProposalOptions,
): Promise<CapabilityResult> {
  const reasonRaw = rawArgs[REASON_ARG];
  const reason = typeof reasonRaw === 'string' ? reasonRaw.trim().slice(0, MAX_REASON) : '';
  if (reason.length === 0) {
    return { ok: false, error: `${REASON_ARG} is required: say what was asked and why.` };
  }
  const { [REASON_ARG]: _omitted, ...capabilityArgs } = rawArgs;
  const validation = validateInput(capabilityArgs, cap.input);
  if (validation.ok === false) return { ok: false, error: validation.error };

  const legacyKeyId = typeof callerOrKey === 'string' ? callerOrKey : null;
  const callerObj = typeof callerOrKey === 'string' ? null : callerOrKey;
  const keyIdForRecord = legacyKeyId ?? (callerObj?.kind === 'api_key' ? callerObj.keyRowId : null);
  const memoryRefId =
    keyIdForRecord ?? (callerObj?.kind === 'oauth' ? `oauth:${callerObj.grantId}` : '');

  let candidateMemoryId: string | null = null;
  if (cap.name === 'propose_org_memory') {
    const contentRaw =
      typeof validation.args.content === 'string' ? validation.args.content.trim() : '';
    if (contentRaw.length < 4) {
      return {
        ok: false,
        error: 'content must be at least 4 characters of clear organizational memory.',
      };
    }
    candidateMemoryId = await recordCandidateOrgMemory(
      ctx,
      memoryRefId,
      client,
      validation.args,
      reason,
    );
  }

  const action: TaskActionV1 = {
    ...buildStagedTaskAction(cap.name, validation.args),
    intent: reason,
  };
  const actsFor = (ctx.userId?.trim() || callerObj?.createdBy.trim() || '').trim();
  const callerKind: 'api_key' | 'oauth' = callerObj ? callerObj.kind : 'api_key';
  const principalId = callerObj ? mcpStagePrincipalId(callerObj) : (legacyKeyId ?? '');
  const deterministicOrigin = `mcp:${callerKind}:${principalId}`;
  const proposer: StagedProposer = {
    origin: legacyKeyId !== null ? `mcp.key.${legacyKeyId}` : deterministicOrigin,
    askLabel: 'Asked by the outside agent',
    stagedLine: `${client ?? 'An outside agent'} staged this through the Mind Light MCP server.`,
    ...(keyIdForRecord !== null
      ? {
          record: {
            kind: 'mcp_key',
            keyId: keyIdForRecord,
            keyName: await readName(ctx, keyIdForRecord),
            actsForUserId: actsFor.length > 0 ? actsFor : null,
            clientLabel: client,
          },
        }
      : {}),
  };

  const bridgeCapabilityCtx: CapabilityContext =
    callerObj === null
      ? ctx
      : {
          ...ctx,
          db: withEnrichedWorkItemTrace(ctx.db, buildMcpStageTraceExtras(callerObj, client)),
        };

  const outcome = await record(action, {
    capabilityContext: bridgeCapabilityCtx,
    userMessage: reason,
    proposer,
  });

  if (outcome.status === 'skipped' || outcome.status === 'failed') {
    return { ok: false, error: `Could not stage this proposal (${outcome.reason}).` };
  }

  const isDuplicate = outcome.status === 'duplicate';
  const nonprofitId = ctx.nonprofitId?.trim() ?? '';
  if (options?.onProposalStaged && nonprofitId.length > 0) {
    try {
      await options.onProposalStaged({
        nonprofitId,
        workItemId: outcome.workItemId,
        dedupeKey: outcome.dedupeKey,
        duplicate: isDuplicate,
        capabilityName: cap.name,
        callerKind,
        principalId,
        actsForUserId: actsFor.length > 0 ? actsFor : null,
        traceOrigin: deterministicOrigin,
        ...(callerObj?.kind === 'oauth'
          ? { oauthClientId: callerObj.clientId, oauthGrantId: callerObj.grantId }
          : {}),
        clientLabel: client,
        targetActors: MCP_STAGE_WAKE_ACTORS,
        stagedAt: (options.now ?? (() => new Date()))().toISOString(),
      });
    } catch {
      // Fail-soft: waking OrgMonitorActor / StandingTaskActor never fails staging.
    }
  }

  return {
    ok: true,
    data: {
      staged: true,
      ...(isDuplicate ? { duplicate: true } : {}),
      status: 'pending_approval',
      workItemId: outcome.workItemId,
      ...(candidateMemoryId ? { candidateMemoryId } : {}),
      message: isDuplicate
        ? 'An identical proposal is already waiting for approval.'
        : 'Proposed. Nothing has run. A person approves or rejects it in Mind Light.',
    },
  };
}
