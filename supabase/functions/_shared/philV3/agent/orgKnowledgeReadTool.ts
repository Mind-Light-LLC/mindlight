/**
 * Phil aware-agent org-knowledge READ tool (Edge / Deno runtime).
 *
 * Surfaces THIS organization's own indexed corpus (`phil_knowledge_chunks`) to the
 * aware ReAct loop as one more in-turn READ tool, mirroring `sectorReadTool.ts`
 * exactly (activate-phil-org-memory-runtime story 3). Before this tool the org RAG
 * corpus was wired only into the classifier fallback path; now the default aware
 * loop can fetch org knowledge mid-turn.
 *
 * Every hit is ROW-ADDRESSABLE: it enters the turn retrieval set carrying the SAME
 * typed `chunk` citation the assist RAG path uses, so the turn verifier
 * (`verifyTurn`) resolves a `[chunk:<id>]` marker against what was actually fetched
 * this turn and a forged / unfetched chunk id can never survive cite-or-strip.
 *
 * TENANT SCOPE: the injected `OrgKnowledgePort` is constructed over the
 * membership-verified nonprofitId (the load-bearing isolation seam); this tool
 * never sees or threads an org id.
 *
 * FAIL-SOFT: the port never throws by contract, and the runner guards anyway; an
 * error or an empty corpus returns a bounded no-results payload with `ok: true`
 * (an empty lookup is an answer, not a failure). Never a raw DB or provider error.
 *
 * Consumes the spine ONLY via sibling agent modules + the org io leaf. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import {
  boundOrgSnippet,
  ORG_KNOWLEDGE_CAPS,
  orgChunkCitation,
  type OrgChunkHit,
  type OrgKnowledgePort,
} from './orgKnowledge.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

/** The tool name the model calls (disjoint from every catalog capability name). */
export const ORG_KNOWLEDGE_READ_TOOL_NAME = 'search_org_knowledge' as const;

/** The tool schema the model sees. `query` is required. */
const ORG_KNOWLEDGE_TOOL: ProviderTool = {
  name: ORG_KNOWLEDGE_READ_TOOL_NAME,
  description:
    "Search THIS organization's own indexed knowledge (mission ledger, program rows, " +
    'financial summaries, imported documents). Use it for organization-specific facts ' +
    'the structured read tools do not cover, NOT for sector-wide rules. Cite a returned ' +
    'excerpt by appending its id marker exactly as given, like [chunk:abc].',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'What organization-specific fact to look up, in plain language.',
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
  return trimmed.length > ORG_KNOWLEDGE_CAPS.queryMax
    ? trimmed.slice(0, ORG_KNOWLEDGE_CAPS.queryMax)
    : trimmed;
}

/** Map one hit to the turn retrieval set entry (typed `chunk` citation attached). */
function hitToSource(hit: OrgChunkHit): RetrievedSource {
  return {
    label: ORG_KNOWLEDGE_READ_TOOL_NAME,
    snippet: boundOrgSnippet(hit.contentText),
    citation: orgChunkCitation(hit),
  };
}

/** Map one hit to the bounded payload entry the model reasons over. */
function hitToPayload(hit: OrgChunkHit): Record<string, unknown> {
  return {
    id: hit.chunkId,
    kind: hit.sourceKind,
    excerpt: boundOrgSnippet(hit.contentText),
  };
}

/**
 * Build the org-knowledge read tool over an injected port. The deployable runner
 * injects the real `createOrgKnowledgePort({ client, nonprofitId })`; tests inject
 * a fake returning scripted hits. The runner is FAIL-SOFT: a throw or an empty
 * result yields a bounded no-results payload with `ok: true` and an empty
 * retrieval contribution, never an error string from the port.
 */
export function createOrgKnowledgeReadTool(port: OrgKnowledgePort): AgentReadTool {
  return {
    tool: ORG_KNOWLEDGE_TOOL,
    capabilityName: ORG_KNOWLEDGE_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const query = readQuery(args);
      if (query.length === 0) {
        return {
          ok: true,
          payload: { note: 'No query given. Provide a plain-language organization question.' },
          retrieved: [],
        };
      }

      let hits: OrgChunkHit[];
      try {
        hits = await port.topK({ query, k: ORG_KNOWLEDGE_CAPS.topK });
      } catch {
        // The port is fail-soft by contract; this guard covers an unexpected throw
        // in the seam itself. Org retrieval must never break a turn.
        hits = [];
      }

      if (hits.length === 0) {
        return {
          ok: true,
          payload: {
            note: 'No matching org knowledge. Answer from what you have, or say you do not have it.',
          },
          retrieved: [],
        };
      }

      const bounded = hits.slice(0, ORG_KNOWLEDGE_CAPS.topKMax);
      return {
        ok: true,
        payload: {
          note:
            "This organization's own indexed knowledge. Cite an excerpt you use by " +
            'appending its id marker exactly, like [chunk:<id>].',
          hits: bounded.map(hitToPayload),
        },
        retrieved: bounded.map(hitToSource),
      };
    },
  };
}
