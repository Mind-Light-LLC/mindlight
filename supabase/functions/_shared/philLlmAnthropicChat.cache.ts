/**
 * Anthropic prompt-cache placement for Phil's /v1/messages bodies.
 *
 * Split out of `philLlmAnthropicChat.ts` on 2026-09-11 so the cache posture is
 * one readable module with one shim-registry entry pointing at it, and so the
 * request builders (`buildBody`, `buildStreamBody`) stay under the file cap.
 *
 * WHAT THE API CACHES. A prefix, rendered in the order tools -> system ->
 * messages, up to each `cache_control` breakpoint. Any byte that differs before a
 * breakpoint invalidates everything after it. So the request must be assembled
 * STABLE PREFIX FIRST: tool definitions, the org-stable system prompt, then the
 * volatile per-page directives, then history, then the user message.
 *
 * Input tokens are ~95% of turn cost, so a cached read (0.1x) is the biggest
 * cost lever available. But a cache WRITE costs 1.25x (5m) or 2x (1h), so a
 * breakpoint whose read never arrives is a surcharge, not a saving.
 *
 * BREAKPOINT 1 sits at the END OF THE STABLE PREFIX: the last system text block
 * that is org-stable. Anthropic's prefix order means this one marker caches
 * tools AND system. Before 2026-09-11 the whole system prompt was one block and
 * carried the marker, which was correct only while every byte of it was stable.
 * It was not: `withPageContextDirective` (agent/loop.ts) writes the page the
 * user is looking at INTO the system prompt, so a user moving between Grants and
 * Finance rewrote the cached prefix on every navigation. `volatileSystem` is the
 * seam that lets a caller hand that directive over separately; it is appended as
 * a second system block AFTER the marker, so it rides outside the cached prefix.
 * Callers that do not split still get the old shape byte for byte.
 *
 * BREAKPOINT 2, the last content block of the last message, is applied ONLY on a
 * request that already carries a `tool_result` (ReAct round 2+). Measured on prod
 * over the 14 days to 2026-08-04, 1,093 phil-v3 calls: 1,069 were round 1 of
 * their correlation id, so a round-1 message breakpoint writes the whole prompt
 * at the write multiplier for a second round that 98% of the time never comes.
 * The mean billed-input multiplier was 1.208 against an uncached 1.0. Where a
 * turn DID reach round 2+, the read worked (0.1x on 10 of 12), which is why the
 * marker is kept for exactly that case.
 *
 * TTL is 1h by DEFAULT as of 2026-08-25 (`philCachePricing.ts`), reversing the
 * 5-minute default of 2026-08-04. Over 248 prod calls: read rate 72% when the
 * prior same-org call was within 5 minutes, 4% when it was 5 to 60 minutes back,
 * and that middle band was over half of traffic. At 1h the write is 2x, so
 * break-even needs a 54.4% read share; converting the 5-60m band projects ~74%.
 * If the read share settles below 54%, set PHIL_ANTHROPIC_CACHE_TTL=5m and the
 * 8/04 posture is back with no deploy. Changing the DEFAULT needs Dishant's word.
 *
 * Kill switch: PHIL_ANTHROPIC_CACHE_DISABLED=1 restores byte-identical bodies,
 * including for a caller that split `volatileSystem` (the two halves are joined
 * back into one system string). Prefixes below the model's cacheable minimum
 * silently do not cache; harmless. That minimum is NOT uniform: 1024 tokens on
 * Sonnet 4.6 but 4096 on Haiku 4.5, so a light-routed turn needs a 4x larger
 * prefix before any of this applies.
 *
 * MODEL FACT. Where the marker sits is a `compat` shim (scripts/audit/
 * shim_registry.json): it encodes how THIS API renders and bills a prefix, not
 * anything about nonprofits. It fails safe: an unrecognised body shape is
 * returned untouched rather than marked wrong.
 */

import { resolveCacheTtl } from './philCachePricing.ts';

/**
 * A FRESH marker object per call, never a shared constant: these are assigned
 * onto two different blocks and a shared reference would alias them. `ttl` is
 * OMITTED at 5m so the revert path produces bodies byte-identical to the
 * pre-2026-08-25 shape rather than an equivalent-but-different one.
 */
export function cacheMarker(): Record<string, unknown> {
  return resolveCacheTtl() === '1h' ? { type: 'ephemeral', ttl: '1h' } : { type: 'ephemeral' };
}

export function isPromptCachingDisabled(): boolean {
  try {
    const v = (Deno.env.get('PHIL_ANTHROPIC_CACHE_DISABLED') ?? '').trim().toLowerCase();
    return v === '1' || v === 'true';
  } catch {
    return false;
  }
}

type CacheableBlock = Record<string, unknown>;

/**
 * True when the request already carries a `tool_result` block, which is the
 * signature of ReAct round 2+: the model asked for a tool on an earlier round
 * and this request feeds the result back. Only such a request has a prior round
 * whose cache entry it can read, so only such a request earns the second
 * breakpoint. Never throws on an odd content shape.
 */
export function isMultiRoundRequest(messages: unknown): boolean {
  if (!Array.isArray(messages)) return false;
  return messages.some((m) => {
    const content = (m as { content?: unknown })?.content;
    if (!Array.isArray(content)) return false;
    return content.some((b) => (b as { type?: unknown })?.type === 'tool_result');
  });
}

/** Options for `applyPromptCaching`. */
export interface PromptCachingOptions {
  /**
   * System text that changes turn to turn (the page the user is on, an open
   * program's read scope). Rendered as a second system block AFTER the cache
   * marker so it never sits inside the cached prefix. Empty or undefined means
   * the caller did not split and the body keeps its historical shape.
   */
  volatileSystem?: string;
}

/** Join the two system halves back into the one string an unsplit caller sends. */
export function joinSystemHalves(stable: string, volatile: string | undefined): string {
  const tail = (volatile ?? '').trim();
  if (tail.length === 0) return stable;
  return stable.length > 0 ? `${stable}\n\n${tail}` : tail;
}

/**
 * Attach the cache breakpoints to a built request body IN PLACE.
 *
 *   system  -> [ { stable text, cache_control }, { volatile text } ]
 *              (the second block only when `volatileSystem` is non-empty)
 *   tail    -> the last message's last content block carries cache_control ONLY
 *              on a multi-round request (a string content is converted to a
 *              one-block array first)
 *
 * With the kill switch on, the body is returned with `system` as ONE plain
 * string (stable + volatile joined), so a split caller and an unsplit caller
 * produce the same bytes. Pure shape transform; never throws.
 */
export function applyPromptCaching(
  body: Record<string, unknown>,
  opts: PromptCachingOptions = {},
): Record<string, unknown> {
  const stable = typeof body.system === 'string' ? body.system : '';
  const volatile = (opts.volatileSystem ?? '').trim();

  if (isPromptCachingDisabled()) {
    if (volatile.length > 0) body.system = joinSystemHalves(stable, volatile);
    return body;
  }

  if (stable.length > 0) {
    const blocks: CacheableBlock[] = [{ type: 'text', text: stable, cache_control: cacheMarker() }];
    if (volatile.length > 0) blocks.push({ type: 'text', text: volatile });
    body.system = blocks;
  } else if (volatile.length > 0) {
    // Nothing stable to cache: send the volatile directive plain, no marker. A
    // marker here would write a prefix that changes every navigation.
    body.system = volatile;
  }

  const messages = body.messages;
  // Round 1 gets the system breakpoint only. Marking the message tail there
  // writes the entire prompt at the write multiplier for a read that, measured
  // on prod, arrives on under 2% of turns. See the header note for the numbers.
  if (Array.isArray(messages) && messages.length > 0 && isMultiRoundRequest(messages)) {
    const last = messages[messages.length - 1] as { content?: unknown };
    if (typeof last.content === 'string' && last.content.length > 0) {
      last.content = [{ type: 'text', text: last.content, cache_control: cacheMarker() }];
    } else if (Array.isArray(last.content) && last.content.length > 0) {
      const blocks = last.content as CacheableBlock[];
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock && typeof lastBlock === 'object') {
        lastBlock.cache_control = cacheMarker();
      }
    }
  }
  return body;
}

/** One segment of the request in the order the API renders it. */
export type RequestSegment =
  'tools' | 'system_stable' | 'system_volatile' | 'history' | 'current_message';

/**
 * Describe a built body as the ordered segments the API will render, marking
 * where each cache breakpoint sits. Pure; read by the cache-order tests and
 * useful in a debug log. `breakpointAfter` names the segment each marker closes.
 */
export function describeRequestOrder(body: Record<string, unknown>): {
  segments: RequestSegment[];
  breakpointAfter: RequestSegment[];
} {
  const segments: RequestSegment[] = [];
  const breakpointAfter: RequestSegment[] = [];
  if (Array.isArray(body.tools) && body.tools.length > 0) segments.push('tools');
  const system = body.system;
  if (typeof system === 'string' && system.length > 0) {
    segments.push('system_stable');
  } else if (Array.isArray(system)) {
    system.forEach((block, index) => {
      const b = block as CacheableBlock;
      const segment: RequestSegment = index === 0 ? 'system_stable' : 'system_volatile';
      segments.push(segment);
      if (b.cache_control !== undefined) breakpointAfter.push(segment);
    });
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length > 1) segments.push('history');
  if (messages.length > 0) {
    segments.push('current_message');
    const last = messages[messages.length - 1] as { content?: unknown };
    if (Array.isArray(last.content)) {
      const tail = last.content[last.content.length - 1] as CacheableBlock | undefined;
      if (tail && tail.cache_control !== undefined) breakpointAfter.push('current_message');
    }
  }
  return { segments, breakpointAfter };
}
