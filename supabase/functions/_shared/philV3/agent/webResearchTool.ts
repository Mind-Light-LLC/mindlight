/**
 * Phil aware-agent live web-research READ tool (Edge / Deno runtime).
 *
 * Surfaces the OPEN WEB to the aware ReAct loop as one more in-turn READ tool,
 * alongside the P0 world-model verbs (`readTools.ts`), the curated sector corpus
 * (`sectorReadTool.ts`), and the org corpus (`orgKnowledgeReadTool.ts`). It lets
 * Phil discover what none of those hold: a funder it has never seen, a live RFP,
 * a program-officer contact, a deadline, a current public fact. It does NOT wrap a
 * world-model registry capability; it wraps the injectable `PhilWebResearchPort`
 * directly, exactly as the sector tool wraps its corpus port.
 *
 * READ-ONLY. This tool only READS the public web; it never navigates a portal,
 * fills a form, or takes any action (that is the separate, governed computer-use
 * surface). Each finding with a real https url enters the turn retrieval set as a
 * `web` citation (`sourceId` is that url). A sentence may cite it with
 * `[web:<sourceId>]`. Findings without a usable url stay uncited. This does not
 * make a web page into an organization row: the marker resolves only to the page
 * fetched this turn.
 *
 * FAIL-SOFT: the port never throws by contract, and the runner guards anyway; an
 * error or an empty web result returns a bounded no-results payload with `ok: true`
 * (an empty lookup is an answer, not a failure). Never a raw provider error string.
 *
 * Consumes the spine ONLY via sibling agent modules + the web-research io leaf. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import { fenceUntrusted } from '../provenance.ts';
import type { ProviderTool } from '../providers/types.ts';
import {
  boundWebSnippet,
  clampWebTopK,
  normalizeWebUrl,
  WEB_RESEARCH_CAPS,
  type PhilWebResearchPort,
  type WebSourceHit,
} from '../skills/webResearch.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

/** The tool name the model calls (disjoint from every catalog capability name). */
export const WEB_RESEARCH_READ_TOOL_NAME = 'search_public_web' as const;

/** Cap on the snippet length of a retrieved source (matches readTools.ts). */
const SOURCE_SNIPPET_MAX = 280;

/** Bound a retrieval-set snippet without an ellipsis character. */
function boundSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SOURCE_SNIPPET_MAX ? trimmed.slice(0, SOURCE_SNIPPET_MAX) : trimmed;
}

/** The tool schema the model sees. `query` is required. */
const WEB_RESEARCH_TOOL: ProviderTool = {
  name: WEB_RESEARCH_READ_TOOL_NAME,
  description:
    'Search the live public web for facts you cannot find in this organization data or the ' +
    'curated libraries: new funders and grant opportunities, open RFPs, application deadlines, ' +
    'program-officer contacts, eligibility rules, and current public information. Use it only ' +
    'when the workspace reads and the sector library do not have the answer. It only READS the ' +
    'web; it cannot open a portal, fill a form, or take any action. Web findings are public ' +
    'pages, not organization rows. When you use one, cite the citationMarker on that result, ' +
    'for example [web:<id>]. Never invent a marker for a url you did not fetch.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'What to research on the public web, in plain language.',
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
  return trimmed.length > WEB_RESEARCH_CAPS.queryMax
    ? trimmed.slice(0, WEB_RESEARCH_CAPS.queryMax)
    : trimmed;
}

/** A `web` citation for a hit with a real url, or null when the url is unusable. */
export function webCitationForHit(hit: WebSourceHit): PhilV3Citation | null {
  const url = normalizeWebUrl(hit.url);
  if (!url) return null;
  const title = hit.title.trim().slice(0, 180);
  return {
    kind: 'web',
    sourceId: url.replace(/\]/g, ''),
    url,
    ...(title.length > 0 ? { title } : {}),
  };
}

/** Map one hit to the turn retrieval set. A real url is citable; a bad url is not. */
function hitToSource(hit: WebSourceHit): RetrievedSource {
  const label = hit.publisher && hit.publisher.length > 0 ? hit.publisher : hit.title;
  const citation = webCitationForHit(hit);
  return {
    label: WEB_RESEARCH_READ_TOOL_NAME,
    snippet: boundSnippet(`${label}: ${hit.snippet}`),
    citation,
    untrusted: true,
  };
}

/** Map one hit to the bounded payload entry the model reasons over. */
function hitToPayload(hit: WebSourceHit): Record<string, unknown> {
  const bounded = boundWebSnippet(hit.snippet);
  const fenced = fenceUntrusted('PUBLIC WEB TEXT', bounded);
  const citation = webCitationForHit(hit);
  return {
    title: hit.title,
    url: hit.url,
    ...(hit.publisher ? { source: hit.publisher } : {}),
    ...(citation && citation.kind === 'web'
      ? { citationMarker: `[web:${citation.sourceId}]` }
      : {}),
    finding: fenced.length > 0 ? fenced : bounded,
  };
}

/**
 * Build the live web-research read tool over an injected port. The deployable
 * runner injects the real OpenRouter-backed web-research port; tests inject a fake
 * returning scripted hits. The runner is FAIL-SOFT: a throw or an empty result
 * yields a bounded no-results payload with `ok: true` and an empty retrieval
 * contribution, never an error string from the port.
 */
export function createWebResearchReadTool(port: PhilWebResearchPort): AgentReadTool {
  return {
    tool: WEB_RESEARCH_TOOL,
    capabilityName: WEB_RESEARCH_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const query = readQuery(args);
      if (query.length === 0) {
        return {
          ok: true,
          payload: { note: 'No query given. Provide a plain-language research question.' },
          retrieved: [],
        };
      }

      let hits: WebSourceHit[];
      try {
        hits = await port.research({ query, k: clampWebTopK(WEB_RESEARCH_CAPS.topK) });
      } catch {
        // The port is fail-soft by contract; this guard covers an unexpected throw
        // in the seam itself. Live research must never break a turn.
        hits = [];
      }

      if (hits.length === 0) {
        return {
          ok: true,
          payload: {
            note: 'No public web results found. Answer from what you have, or say you do not have it.',
          },
          retrieved: [],
        };
      }

      const bounded = hits.slice(0, WEB_RESEARCH_CAPS.topKMax);
      return {
        ok: true,
        payload: {
          note:
            'Public web findings (not organization rows). Cite a finding you use with its ' +
            'citationMarker, [web:<id>]. Do not invent a marker.',
          results: bounded.map(hitToPayload),
        },
        retrieved: bounded.map(hitToSource),
      };
    },
  };
}
