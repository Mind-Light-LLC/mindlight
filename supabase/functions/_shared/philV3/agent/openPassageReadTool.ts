/**
 * `open_passage`: progressive disclosure over the organization's own corpus (MF3).
 *
 * `search_org_knowledge` returns four 900-character excerpts, so Phil sees a
 * window or nothing: a figure two sentences past the cut, or the table a quote
 * sits in, is out of reach unless a second search happens to land on it. This
 * tool lets the model open the passage AROUND an excerpt it already has: the
 * anchor chunk plus up to `passageWindowMax` neighbors on each side, in document
 * order, from the same source. Bandwidth on demand rather than on every turn.
 *
 * Every returned passage is its own retrieved source with a typed `chunk`
 * citation, so a sentence grounded in a neighbor is cited to that neighbor and
 * content-checked against its text, exactly like a search hit. Tenant scope is
 * the port's, by construction; a chunk id from another organization yields
 * nothing. Fail-soft: a port without `neighbors`, a bad id, or a thrown read
 * all yield a bounded no-results payload with `ok: true`.
 */
import type { ProviderTool } from '../providers/types.ts';
import {
  boundOrgSnippet,
  clampPassageWindow,
  ORG_KNOWLEDGE_CAPS,
  orgChunkCitation,
  type OrgChunkHit,
  type OrgKnowledgePort,
} from './orgKnowledge.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

/** The tool name the model calls (disjoint from every catalog capability name). */
export const OPEN_PASSAGE_READ_TOOL_NAME = 'open_passage' as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OPEN_PASSAGE_TOOL: ProviderTool = {
  name: OPEN_PASSAGE_READ_TOOL_NAME,
  description:
    'Open the passage around one excerpt that search_org_knowledge already returned: ' +
    'that chunk plus up to ' +
    `${ORG_KNOWLEDGE_CAPS.passageWindowMax} neighboring chunks before and after it, in document ` +
    'order. Use it when an excerpt cuts off mid-thought, a table or list continues past it, ' +
    'or you need the surrounding context before citing. Cite each returned passage by its ' +
    'own id marker exactly as given, like [chunk:abc]; a neighbor is its own source.',
  inputSchema: {
    type: 'object',
    properties: {
      chunk_id: {
        type: 'string',
        description: 'The id of an excerpt search_org_knowledge returned this turn.',
      },
      before: {
        type: 'integer',
        description: `Chunks to include before it, 0 to ${ORG_KNOWLEDGE_CAPS.passageWindowMax} (default 1).`,
      },
      after: {
        type: 'integer',
        description: `Chunks to include after it, 0 to ${ORG_KNOWLEDGE_CAPS.passageWindowMax} (default 1).`,
      },
    },
    required: ['chunk_id'],
  },
};

function readChunkId(args: Record<string, unknown>): string {
  const value = args.chunk_id;
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed : '';
}

function hitToSource(hit: OrgChunkHit): RetrievedSource {
  return {
    label: OPEN_PASSAGE_READ_TOOL_NAME,
    snippet: boundOrgSnippet(hit.contentText),
    citation: orgChunkCitation(hit),
  };
}

function hitToPayload(hit: OrgChunkHit): Record<string, unknown> {
  return { id: hit.chunkId, kind: hit.sourceKind, excerpt: boundOrgSnippet(hit.contentText) };
}

/**
 * Build the open-passage read tool over an injected org-knowledge port. The
 * runner injects the real port (which implements `neighbors`); a fake without
 * it still constructs, and every call yields the bounded no-results payload.
 */
export function createOpenPassageReadTool(port: OrgKnowledgePort): AgentReadTool {
  return {
    tool: OPEN_PASSAGE_TOOL,
    capabilityName: OPEN_PASSAGE_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const chunkId = readChunkId(args);
      if (chunkId.length === 0) {
        return {
          ok: true,
          payload: {
            note: 'No valid chunk_id given. Pass the id of an excerpt search_org_knowledge returned.',
          },
          retrieved: [],
        };
      }
      const before = args.before === undefined ? 1 : clampPassageWindow(args.before);
      const after = args.after === undefined ? 1 : clampPassageWindow(args.after);

      let hits: OrgChunkHit[] = [];
      if (port.neighbors) {
        try {
          hits = await port.neighbors({ chunkId, before, after });
        } catch {
          // The port is fail-soft by contract; this covers an unexpected throw.
          hits = [];
        }
      }
      if (hits.length === 0) {
        return {
          ok: true,
          payload: {
            note: 'No passage found for that id in this organization. Use an id from this turn.',
          },
          retrieved: [],
        };
      }
      return {
        ok: true,
        payload: { anchor: chunkId, passages: hits.map(hitToPayload) },
        retrieved: hits.map(hitToSource),
      };
    },
  };
}
