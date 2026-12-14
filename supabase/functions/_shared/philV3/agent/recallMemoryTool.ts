/**
 * Phil aware-agent mid-turn memory recall READ tool (Edge / Deno runtime).
 *
 * Exposes bounded mid-turn recall over `AgentMemoryPort` (`recall_memory`) so the
 * ReAct loop can query durable prior organization memories on a focused sub-topic
 * that surfaced mid-turn (after reading a grant, fund, or thread), rather than
 * relying solely on the pre-loop turn-opening recall.
 *
 * TENANT & ACCESS ISOLATION:
 *   - `nonprofitId` is closed over at construction time from verified runner
 *     ingress and is NEVER accepted from model arguments (`additionalProperties: false`).
 *   - `awareRunnerPort` constructs this tool ONLY when record access permits
 *     unclassified/memory context (`recallWithRecordAccess`), and every call runs
 *     through the visibility-enforced `AgentMemoryPort`.
 *
 * GOVERNANCE INVARIANT (CITE-OR-STRIP):
 *   - Every `RetrievedSource` emitted in `ReadToolResult.retrieved` carries
 *     `label: 'memory'` and `citation: null`, even if an injected port attempts to
 *     attach a citation or alternate label.
 *   - Every tool payload carries `framing: '[working_context: unverified]'` and an
 *     explicit note that recalled memories are background framing only and never
 *     license uncited factual organization claims (`verifyTurn` cite-or-strip).
 *
 * FAIL-SOFT: an empty `nonprofitId`, an empty/non-string `query`, or any port error
 * returns `ok: true` with `count: 0`, `memories: []`, and `retrieved: []`.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import { fenceUntrusted } from '../provenance.ts';
import type { ProviderTool } from '../providers/types.ts';
import { memoryReaderId } from './loop/memoryRecall.ts';
import type {
  AgentMemoryPort,
  AgentReadTool,
  ReadToolContext,
  ReadToolResult,
  RetrievedSource,
} from './types.ts';

/** Canonical tool name offered to the model. */
export const RECALL_MEMORY_READ_TOOL_NAME = 'recall_memory' as const;

/** Mandatory framing marker stamped onto every mid-turn memory recall payload. */
export const RECALL_MEMORY_FRAMING = '[working_context: unverified]' as const;

/** Producer bounds for mid-turn memory recall queries, snippets, and row counts. */
export const RECALL_MEMORY_CAPS = {
  queryMax: 240,
  snippetMax: 400,
  maxResults: 14,
} as const;

const GOVERNANCE_FRAMING_NOTE =
  'Recalled durable memories are [working_context: unverified] background framing only. ' +
  'They carry citation: null and never license uncited factual organization claims; ' +
  'read live workspace records or indexed documents before asserting specific organization facts.';

const RECALL_MEMORY_TOOL: ProviderTool = {
  name: RECALL_MEMORY_READ_TOOL_NAME,
  description:
    'Recall durable prior memories saved earlier for THIS organization (working preferences, ' +
    'historical context, prior decisions) on a specific topic. Results are ' +
    '[working_context: unverified] background framing only with citation: null and never ' +
    'license uncited factual organization claims; use live workspace read tools for citeable facts.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Plain-language topic or question to recall from durable organization memory.',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
};

export interface CreateRecallMemoryReadToolOptions {
  readonly port: AgentMemoryPort;
  readonly nonprofitId: string;
}

function normalizeBounded(value: unknown, maxChars: number): string {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  return collapsed.length > maxChars ? collapsed.slice(0, maxChars) : collapsed;
}

function isMemorySourceVisibleToReader(
  source: RetrievedSource,
  scopedNonprofitId: string,
  readerUserId: string | undefined,
): boolean {
  const meta = source.memory;
  if (meta === undefined) return true;
  if (!meta || !meta.id || meta.nonprofitId !== scopedNonprofitId) return false;
  return (
    meta.visibility === 'team' || (Boolean(readerUserId) && memoryReaderId(meta) === readerUserId)
  );
}

function emptyRecallResult(reasonNote?: string): ReadToolResult {
  return {
    ok: true,
    payload: {
      ok: true,
      framing: RECALL_MEMORY_FRAMING,
      note: reasonNote ?? GOVERNANCE_FRAMING_NOTE,
      count: 0,
      memories: [],
    },
    retrieved: [],
  };
}

/**
 * Build the governed `recall_memory` read tool over an injected `AgentMemoryPort`
 * with `nonprofitId` closed over from verified runner ingress.
 */
export function createRecallMemoryReadTool(
  options: CreateRecallMemoryReadToolOptions,
): AgentReadTool {
  const scopedNonprofitId = options.nonprofitId.trim();

  return {
    tool: RECALL_MEMORY_TOOL,
    capabilityName: RECALL_MEMORY_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const query = normalizeBounded(args.query, RECALL_MEMORY_CAPS.queryMax);
      if (scopedNonprofitId.length === 0 || query.length === 0) {
        return emptyRecallResult('No recall performed. ' + GOVERNANCE_FRAMING_NOTE);
      }

      let rawSources: RetrievedSource[];
      try {
        const recalled = await options.port.recall(scopedNonprofitId, query);
        rawSources = Array.isArray(recalled) ? recalled : [];
      } catch {
        return emptyRecallResult();
      }

      const readerUserId = ctx.capabilityContext?.userId?.trim() || undefined;
      const retrieved: RetrievedSource[] = [];
      const memories: Array<Record<string, unknown>> = [];

      for (const candidate of rawSources) {
        if (!candidate || typeof candidate !== 'object') continue;
        if (!isMemorySourceVisibleToReader(candidate, scopedNonprofitId, readerUserId)) continue;
        const snippet = normalizeBounded(candidate.snippet, RECALL_MEMORY_CAPS.snippetMax);
        if (snippet.length === 0) continue;

        retrieved.push({
          label: 'memory',
          snippet,
          citation: null,
          ...(candidate.memory ? { memory: candidate.memory } : {}),
          ...(candidate.untrusted ? { untrusted: true } : {}),
        });

        const displaySnippet = candidate.untrusted
          ? fenceUntrusted('PUBLIC WEB TEXT', snippet) || snippet
          : snippet;
        memories.push({
          ...(candidate.memory?.id ? { id: candidate.memory.id } : {}),
          snippet: displaySnippet,
          framing: RECALL_MEMORY_FRAMING,
          citation: null,
          ...(candidate.memory?.scope ? { scope: candidate.memory.scope } : {}),
          ...(candidate.memory?.observedAt ? { observedAt: candidate.memory.observedAt } : {}),
          ...(candidate.untrusted ? { untrusted: true } : {}),
        });

        if (memories.length >= RECALL_MEMORY_CAPS.maxResults) break;
      }

      if (memories.length === 0) {
        return emptyRecallResult();
      }

      return {
        ok: true,
        payload: {
          ok: true,
          framing: RECALL_MEMORY_FRAMING,
          note: GOVERNANCE_FRAMING_NOTE,
          count: memories.length,
          memories,
        },
        retrieved,
      };
    },
  };
}
