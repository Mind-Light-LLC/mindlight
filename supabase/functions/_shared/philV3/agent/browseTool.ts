/**
 * Phil aware-agent read-only page-browse READ tool (Edge / Deno runtime).
 *
 * Surfaces Phil's READ-ONLY computer-use capability to the aware ReAct loop as one
 * more in-turn READ tool: given a public URL, it opens the page in a real headless
 * browser (via the self-hosted `api/phil-browse.js` service behind the injected
 * `PhilBrowsePort`) and returns the rendered title + visible text, for pages a plain
 * web fetch cannot render. It pairs with `search_public_web`: research FINDS a url,
 * browse READS the page behind it when the snippet is not enough.
 *
 * READ-ONLY AND COARSE. The tool only READS a page; it never clicks, types, submits a
 * form, or takes any action (enforced end-to-end by the Node service, which exposes
 * navigation + extraction only). A page read enters the turn retrieval set as COARSE
 * framing (`citation: null`): it is not org data and not a curated chunk, so the closed
 * typed-citation set and the evidence contract are untouched and org / curated evidence
 * always outranks it. The payload carries the page's real final url so Phil attributes
 * it in prose without minting a forgeable typed org claim.
 *
 * FAIL-SOFT: the port returns `null` on any failure by contract, and the runner guards
 * anyway; a null result or a missing url returns a bounded no-result payload with
 * `ok: true`. Never a raw error string.
 *
 * Consumes the spine ONLY via sibling agent modules + the browse io leaf + the
 * web-research io leaf (url normalization). No cross-runtime import. No `any`. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import { fenceUntrusted } from '../provenance.ts';
import {
  boundBrowseText,
  BROWSE_CAPS,
  type BrowseResult,
  type PhilBrowsePort,
} from '../skills/browse.io.ts';
import { normalizeWebUrl, webPublisherFromUrl } from '../skills/webResearch.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

/** The tool name the model calls (disjoint from every catalog capability name). */
export const BROWSE_READ_TOOL_NAME = 'browse_public_page' as const;

/** Cap on the snippet length of a retrieved source (matches readTools.ts). */
const SOURCE_SNIPPET_MAX = 280;

/** Bound a retrieval-set snippet without an ellipsis character. */
function boundSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SOURCE_SNIPPET_MAX ? trimmed.slice(0, SOURCE_SNIPPET_MAX) : trimmed;
}

/** The tool schema the model sees. `url` is required. */
const BROWSE_TOOL: ProviderTool = {
  name: BROWSE_READ_TOOL_NAME,
  description:
    'Open a public web page in a real browser and READ what it renders: the page title ' +
    'and visible text. Use it for a specific url (often one search_public_web returned) whose ' +
    'content a plain search snippet did not capture, such as a JavaScript funder portal, an RFP ' +
    'viewer, or a program page. It only READS the page; it cannot click, type, log in, or submit ' +
    'anything. The page content is public information, not this organization data, so attribute ' +
    'it by naming the page and its url; never write a typed id marker for it.',
  inputSchema: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'The full public https url of the page to read.',
      },
    },
    required: ['url'],
  },
};

/** Read + validate the model's `url` arg; '' when absent, non-string, or not http(s). */
function readUrl(args: Record<string, unknown>): string {
  const value = args.url;
  if (typeof value !== 'string' || value.length > BROWSE_CAPS.urlMax) return '';
  return normalizeWebUrl(value);
}

/** Map a page read to the coarse turn-retrieval source (citation null). */
function resultToSource(result: BrowseResult): RetrievedSource {
  const label =
    result.title.trim().length > 0
      ? result.title.trim()
      : webPublisherFromUrl(result.finalUrl) || result.finalUrl;
  return {
    label: BROWSE_READ_TOOL_NAME,
    snippet: boundSnippet(`${label}: ${result.text}`),
    citation: null,
    untrusted: true,
  };
}

/**
 * Build the read-only browse read tool over an injected port. The deployable runner
 * injects the real authenticated client of `api/phil-browse.js`; tests inject a fake
 * returning a scripted result or null. FAIL-SOFT: a null result, a throw, or a
 * missing url yields a bounded no-result payload with `ok: true` and no retrieval
 * contribution, never an error string.
 */
export function createBrowseReadTool(port: PhilBrowsePort): AgentReadTool {
  return {
    tool: BROWSE_TOOL,
    capabilityName: BROWSE_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx: ReadToolContext): Promise<ReadToolResult> {
      const url = readUrl(args);
      if (url.length === 0) {
        return {
          ok: true,
          payload: { note: 'Provide a single full public https url to read.' },
          retrieved: [],
        };
      }

      let result: BrowseResult | null;
      try {
        result = await port.browse(url);
      } catch {
        // The port is fail-soft by contract; this guard covers an unexpected throw.
        result = null;
      }

      if (!result || result.text.trim().length === 0) {
        return {
          ok: true,
          payload: {
            note: 'The page could not be read. Answer from what you have, or say you could not open it.',
          },
          retrieved: [],
        };
      }

      const bounded = boundBrowseText(result.text);
      const fenced = fenceUntrusted('PUBLIC WEB TEXT', bounded);
      return {
        ok: true,
        payload: {
          note:
            'Public page content (not this organization data). Attribute it by naming the page ' +
            'and its url; do not write a typed id marker for it.',
          page: { url: result.finalUrl, title: result.title, text: fenced || bounded },
        },
        retrieved: [resultToSource({ ...result, text: bounded })],
      };
    },
  };
}
