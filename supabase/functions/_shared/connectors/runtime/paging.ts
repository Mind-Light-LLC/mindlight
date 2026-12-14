/**
 * Paging, as pure functions over a `PageSpec`.
 *
 * ── Why this is its own module and why it is pure ────────────────────────────
 *
 * Thirteen adapters each solved paging privately, and two of them got it wrong
 * in a way nobody could see. `SalesforceAdapter` issues
 * `... ORDER BY LastModifiedDate DESC LIMIT 500` with no cursor loop, and
 * `BloomerangAdapter` requests `constituents?take=100` and stops. Neither errors.
 * Neither logs. An organization with 4,000 donors syncs 500 of them and the
 * screen looks fine, because a short list and a complete list are the same shape.
 *
 * That is not thirteen mistakes, it is one mistake made where nothing could test
 * it: the paging decision was tangled with the HTTP call, the OAuth refresh and
 * the upsert. Here it is a pure function of (spec, page number, last response),
 * so the truncation cases are unit tests rather than production incidents.
 *
 * `style: 'none'` is a CLAIM that the endpoint returns everything in one
 * response, not a default. `defineConnector` makes `page` a required field for
 * exactly this reason: a spec author has to say which of the five it is, and
 * saying `none` about a paged endpoint is a lie a reviewer can see, whereas
 * omitting the field is a lie nobody can.
 *
 * `next_url` (added for Salesforce) is cursor-shaped but the cursor IS the next
 * request: the vendor answers with a URL, not a token to append. So it emits no
 * query parameters at all, and the transport resolves the cursor against the
 * base URL instead of building a request around it.
 *
 * `cursorFrom: 'last_item_id'` (added for Stripe) is the other direction: the
 * response names no continuation at all, and the cursor is the last RECORD'S
 * id sent back as `starting_after`. That needs the records, not just their
 * count, so `nextPage` takes an optional `items` argument that only this style
 * reads. Stripe's own executor is `_shared/stripe/listWalk.ts` (the SDK owns
 * auth and the per-account header), so the declaration here is what a reviewer
 * checks that walker against rather than a second implementation of it.
 */
import type { EndpointSpec, PageSpec } from '../types.ts';

/** Ceiling on records requested per page, whatever a spec asks for. */
export const MAX_PAGE_SIZE = 500;

/**
 * Ceiling on pages walked in one sync.
 *
 * A runaway loop against a vendor whose cursor never terminates would hammer
 * their API until something else stopped it. Reaching this is reported as an
 * incomplete sync rather than a successful one: see `PageWalk.truncated`.
 */
export const MAX_PAGES = 2_000;

/**
 * Ceiling on pages walked across a multi-slice chunked `connector_import` chain.
 *
 * Vendors with 50-row pages need 4,000 pages for 200,000 records and 10,000
 * pages for 500,000 records; single-invocation `fetchAll` retains `MAX_PAGES`
 * while worker-sliced imports use `MAX_CHUNKED_PAGES`.
 */
export const MAX_CHUNKED_PAGES = 10_000;

/** Read a dotted path out of a JSON body. Returns undefined rather than throwing. */
export function readPath(body: unknown, path: string | undefined): unknown {
  if (!path) return body;
  let cursor: unknown = body;
  for (const key of path.split('.')) {
    if (cursor === null || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[key];
  }
  return cursor;
}

/** The records in one response, or [] when the path does not resolve to a list. */
export function extractItems(body: unknown, endpoint: EndpointSpec): unknown[] {
  const found = readPath(body, endpoint.itemsPath);
  return Array.isArray(found) ? found : [];
}

export interface PageState {
  /** Zero-based index of the page about to be requested. */
  index: number;
  /** Records already taken, used by `offset`. */
  taken: number;
  /** Opaque cursor from the previous response, used by `cursor` and `next_url`. */
  cursor?: string;
}

/** Query parameters for the page described by `state`. */
export function pageParams(page: PageSpec, state: PageState): Record<string, string> {
  const params: Record<string, string> = {};
  const size = Math.min(page.size ?? 100, MAX_PAGE_SIZE);

  // `none` is one unparameterized request. `next_url` never emits parameters
  // either: the vendor hands back a complete URL, and appending anything to a
  // request the vendor built (a size, a since filter) would corrupt it.
  if (page.sizeParam && page.style !== 'none' && page.style !== 'next_url') {
    params[page.sizeParam] = String(size);
  }

  switch (page.style) {
    case 'cursor':
      // No cursor on the first request. Sending an empty one is how some vendors
      // return page one forever.
      if (state.cursor && page.param) params[page.param] = state.cursor;
      break;
    case 'offset':
      if (page.param) params[page.param] = String(state.taken);
      break;
    case 'page':
      // Vendors number from 1 far more often than from 0, so 1 is the default
      // and a zero-based vendor declares `firstPage: 0`. This comment used to
      // say such a vendor should declare `offset` instead; that was wrong,
      // because `offset` emits the count of records already taken, which only
      // equals a page index when the page size is 1.
      if (page.param) params[page.param] = String(state.index + (page.firstPage ?? 1));
      break;
    case 'next_url':
    case 'none':
      break;
  }
  return params;
}

/**
 * The next state for a `cursorFrom: 'last_item_id'` walk.
 *
 * Stripe's cursor is not in the response at all: `starting_after` takes the id
 * of the last object on the page, and the end of the walk is announced by
 * `has_more: false` on a page that is often completely full. None of the other
 * four styles can say that. `offset` would re-derive positions the vendor does
 * not honour, and `none` would be a lie about a paged endpoint.
 *
 * BOTH failure branches throw rather than returning null. Returning null here
 * would mean "the walk finished", and a short list is indistinguishable from a
 * complete one on screen: that is the entire bug this module was written to
 * end. `listWalk.ts`, which executes Stripe against the SDK, reports the same
 * two conditions as `truncated: true` because it has a channel for saying
 * "incomplete"; a pure decision function does not, so it refuses loudly.
 */
function nextLastItemIdPage(
  page: PageSpec,
  state: PageState,
  body: unknown,
  taken: number,
  items?: readonly unknown[],
): PageState | null {
  if (readPath(body, page.morePath) !== true) return null;

  if (!items) {
    throw new Error(
      `paging: cursorFrom 'last_item_id' needs the page records to read a cursor from, ` +
        'and the executor passed none',
    );
  }

  const last = items[items.length - 1];
  const id = typeof last === 'object' && last !== null ? (last as { id?: unknown }).id : undefined;
  if (typeof id !== 'string' || !id) {
    throw new Error(
      `paging: the vendor says there is another page but the last record carries no id, ` +
        'so there is no cursor to continue from',
    );
  }

  return { index: state.index + 1, taken, cursor: id };
}

/**
 * The state for the next request, or null when the walk is finished.
 *
 * Finishing is decided from the RESPONSE, never from a count the caller keeps.
 * A short page ends the walk for offset and page styles; a missing cursor ends
 * it for cursor style; `none` is always one page.
 *
 * `items` is only read by a `cursorFrom: 'last_item_id'` walk, which is the one
 * style whose cursor is not anywhere in the body. An executor that does not
 * page that way may keep omitting it.
 */
export function nextPage(
  page: PageSpec,
  state: PageState,
  body: unknown,
  itemCount: number,
  items?: readonly unknown[],
): PageState | null {
  if (page.style === 'none') return null;
  if (itemCount === 0) return null;

  const taken = state.taken + itemCount;

  if (page.style === 'cursor' && page.cursorFrom === 'last_item_id') {
    return nextLastItemIdPage(page, state, body, taken, items);
  }

  if (page.style === 'cursor' || page.style === 'next_url') {
    const raw = readPath(body, page.cursorPath);
    const cursor = typeof raw === 'string' && raw ? raw : undefined;
    // An endpoint that stops sending a cursor is done, even on a full page.
    // For `next_url` the cursor is the vendor's next-page URL itself
    // (Salesforce's `nextRecordsUrl`); a final `done` page simply omits it.
    return cursor ? { index: state.index + 1, taken, cursor } : null;
  }

  // A page shorter than requested is the last one. Vendors that pad the final
  // page to full size are handled by the zero-item check on the next round.
  const size = Math.min(page.size ?? 100, MAX_PAGE_SIZE);
  if (itemCount < size) return null;

  return { index: state.index + 1, taken };
}
