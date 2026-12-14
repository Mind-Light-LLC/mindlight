/**
 * Phil aware-agent sector-knowledge READ tool (Edge / Deno runtime).
 *
 * Surfaces the GLOBAL curated sector corpus (`phil_sector_knowledge_chunks`) to
 * the aware ReAct loop as one more in-turn READ tool, alongside the P0
 * world-model verbs from `readTools.ts`. Unlike those, it does NOT wrap a
 * world-model registry capability: the corpus is platform-curated and
 * cross-org (no tenant scope), so the tool wraps the injectable
 * `SectorKnowledgePort` directly, exactly as the assist retrieval port wraps
 * the org-chunk corpus.
 *
 * Every hit is ROW-ADDRESSABLE: it enters the turn retrieval set carrying a
 * typed `sector` citation, so the turn verifier (`verifyTurn`) resolves a
 * `[sector:<id>]` marker against what was actually fetched this turn and a
 * forged / unfetched sector id can never survive cite-or-strip. The payload
 * fed back to the model labels each excerpt with its source ("IRS Publication
 * 1771 (p. 5)") and instructs the marker shape, mirroring how the program
 * marker is instructed by the tool data.
 *
 * FAIL-SOFT: the port never throws by contract, and the runner guards anyway;
 * an error or an empty corpus returns a bounded no-results payload with
 * `ok: true` (an empty lookup is an answer, not a failure). Never a raw DB or
 * provider error string.
 *
 * Consumes the spine ONLY via sibling agent modules + the sector io leaf. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import {
  boundSectorSnippet,
  normalizeSectorCategories,
  SECTOR_CATEGORIES,
  SECTOR_KNOWLEDGE_CAPS,
  sectorCitation,
  sectorSourceLabel,
  type SectorChunkHit,
  type SectorKnowledgePort,
} from '../skills/sectorKnowledge.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

/** The tool name the model calls (disjoint from every catalog capability name). */
export const SECTOR_READ_TOOL_NAME = 'search_sector_knowledge' as const;

/** Cap on the snippet length of a retrieved source (matches readTools.ts). */
const SOURCE_SNIPPET_MAX = 280;

/** Bound a retrieval-set snippet without an ellipsis character. */
function boundSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SOURCE_SNIPPET_MAX ? trimmed.slice(0, SOURCE_SNIPPET_MAX) : trimmed;
}

/** The tool schema the model sees. `query` is required; `category` optionally filters. */
const SECTOR_TOOL: ProviderTool = {
  name: SECTOR_READ_TOOL_NAME,
  description:
    'Search the curated nonprofit-sector knowledge library (IRS publications, federal grant ' +
    'rules, governance and compliance guidance). Use it for sector-wide rules and best ' +
    'practices, NOT for facts about this specific organization. Cite a returned excerpt by ' +
    'appending its id marker exactly as given, like [sector:abc].',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'What sector rule or guidance to look up, in plain language.',
      },
      category: {
        type: 'string',
        enum: [...SECTOR_CATEGORIES],
        description: 'Optional corpus category filter.',
      },
    },
    required: ['query'],
  },
};

/** Read the model's `query` arg defensively; '' when absent or non-string. */
function readQuery(args: Record<string, unknown>): string {
  const value = args.query;
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > SECTOR_KNOWLEDGE_CAPS.queryMax
    ? trimmed.slice(0, SECTOR_KNOWLEDGE_CAPS.queryMax)
    : trimmed;
}

/** Read the model's optional `category` arg; [] when absent, unknown, or non-string. */
function readCategories(args: Record<string, unknown>): readonly string[] {
  const value = args.category;
  if (typeof value !== 'string' || value.trim().length === 0) return [];
  return normalizeSectorCategories([value.trim()]);
}

/** Map one hit to the turn retrieval set entry (typed `sector` citation attached). */
function hitToSource(hit: SectorChunkHit): RetrievedSource {
  return {
    label: SECTOR_READ_TOOL_NAME,
    snippet: boundSnippet(`${sectorSourceLabel(hit)}: ${hit.contentText}`),
    citation: sectorCitation(hit),
  };
}

/** Map one hit to the bounded payload entry the model reasons over. */
function hitToPayload(hit: SectorChunkHit): Record<string, unknown> {
  return {
    id: hit.chunkId,
    source: sectorSourceLabel(hit),
    publisher: hit.sourcePublisher,
    category: hit.category,
    excerpt: boundSectorSnippet(hit.contentText),
  };
}

/**
 * Build the sector-knowledge read tool over an injected port. The deployable
 * runner injects the real `createSectorKnowledgePort(client)`; tests inject a
 * fake returning scripted hits. The runner is FAIL-SOFT: a throw or an empty
 * result yields a bounded no-results payload with `ok: true` and an empty
 * retrieval contribution, never an error string from the port.
 */
export function createSectorReadTool(port: SectorKnowledgePort): AgentReadTool {
  return {
    tool: SECTOR_TOOL,
    capabilityName: SECTOR_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const query = readQuery(args);
      if (query.length === 0) {
        return {
          ok: true,
          payload: { note: 'No query given. Provide a plain-language sector question.' },
          retrieved: [],
        };
      }

      let hits: SectorChunkHit[];
      try {
        hits = await port.topK({
          query,
          k: SECTOR_KNOWLEDGE_CAPS.topK,
          categories: readCategories(args),
        });
      } catch {
        // The port is fail-soft by contract; this guard covers an unexpected throw
        // in the seam itself. Sector retrieval must never break a turn.
        hits = [];
      }

      if (hits.length === 0) {
        return {
          ok: true,
          payload: {
            note: 'No sector guidance matched. Answer from what you have, or say you do not have it.',
          },
          retrieved: [],
        };
      }

      const bounded = hits.slice(0, SECTOR_KNOWLEDGE_CAPS.topKMax);
      return {
        ok: true,
        payload: {
          note:
            'Curated sector guidance (not organization data). Cite an excerpt you use by ' +
            'appending its id marker exactly, like [sector:<id>].',
          hits: bounded.map(hitToPayload),
        },
        retrieved: bounded.map(hitToSource),
      };
    },
  };
}
