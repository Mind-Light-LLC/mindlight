/**
 * Shared Monday.com GraphQL v2 transport and manifest/page fetchers.
 *
 * Authenticates via `POST https://api.monday.com/v2` with `Authorization: <apiKey>`
 * and `API-Version: 2024-10` through `fetchNoRedirect`. Honors HTTP `429`
 * (`Retry-After`) and Monday GraphQL `ComplexityException` backoff via `decideRetry`.
 * No `any`. No em dashes.
 */

import { decideRetry, parseRetryAfter } from '../connectors/runtime/retry.ts';
import { fetchNoRedirect } from '../ssrfGuard.ts';
import {
  classifyMondayBoard,
  projectMondayBoardItems,
  type MondayBoardMeta,
  type MondayColumnMeta,
  type MondayColumnValue,
  type MondayRawItem,
} from './mondayItemProjection.ts';
import { ConnectorAuthError, RateLimitRetryError } from './types.ts';

export {
  classifyMondayBoard,
  projectMondayBoardItems,
  type MondayBoardMeta,
  type MondayColumnMeta,
  type MondayColumnValue,
  type MondayRawItem,
};

export const MONDAY_API_URL = 'https://api.monday.com/v2';
export const MONDAY_API_VERSION = '2024-10';
export const MONDAY_PAGE_LIMIT = 100;

export type MondaySend = (url: string, init: RequestInit) => Promise<Response>;

export interface MondayRequestDeps {
  request?: MondaySend;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxWaitMs?: number;
  signal?: AbortSignal;
}

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

export function cleanMondayApiKey(raw: string): string {
  return raw.replace(/^Bearer\s+/i, '').trim();
}

export function mondayHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: cleanMondayApiKey(apiKey),
    'API-Version': MONDAY_API_VERSION,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

function parseComplexityRetryMs(errors: unknown[]): {
  isComplexity: boolean;
  retryAfterMs?: number;
} {
  for (const entry of errors) {
    const err = asObj(entry);
    const ext = asObj(err.extensions);
    const code = str(ext.code) ?? str(err.error_code) ?? '';
    const msg = str(err.message) ?? '';
    if (
      /ComplexityException|COMPLEXITY_BUDGET_EXHAUSTED/i.test(code) ||
      /ComplexityException|complexity budget/i.test(msg)
    ) {
      const secExt = typeof ext.retry_in_seconds === 'number' ? ext.retry_in_seconds : undefined;
      const secMatch = msg.match(/reset in\s+(\d+)\s*second/i);
      const sec = secExt ?? (secMatch ? Number(secMatch[1]) : undefined);
      return {
        isComplexity: true,
        retryAfterMs:
          sec !== undefined && Number.isFinite(sec) ? Math.max(0, sec * 1000) : undefined,
      };
    }
  }
  return { isComplexity: false };
}

export async function mondayGraphqlRequest(
  apiKey: string,
  query: string,
  variables: Record<string, unknown> = {},
  deps: MondayRequestDeps = {},
): Promise<{ data: Record<string, unknown>; retries: string[] }> {
  const send: MondaySend = deps.request ?? ((url, init) => fetchNoRedirect(url, init));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const retries: string[] = [];

  for (let attempt = 1; ; attempt += 1) {
    if (deps.signal?.aborted) throw new Error('Monday.com request aborted due to time budget');
    const resp = await send(MONDAY_API_URL, {
      method: 'POST',
      headers: mondayHeaders(apiKey),
      body: JSON.stringify({ query, variables }),
    });
    if (resp.status === 401 || resp.status === 403) {
      await resp.body?.cancel();
      throw new ConnectorAuthError('monday', resp.status);
    }
    if (!resp.ok) {
      const retryAfter = parseRetryAfter(resp.headers.get('Retry-After'), now());
      await resp.body?.cancel();
      const decision = decideRetry({ status: resp.status, attempt, retryAfter });
      if (
        resp.status === 429 &&
        deps.maxWaitMs !== undefined &&
        decision.delayMs > deps.maxWaitMs
      ) {
        throw new RateLimitRetryError('monday', decision.delayMs);
      }
      if (!decision.retry) {
        throw new Error(`Monday.com GraphQL HTTP ${resp.status}: ${decision.reason}`);
      }
      retries.push(decision.reason);
      await sleep(decision.delayMs);
      continue;
    }

    const body = asObj(await resp.json());
    const gqlErrors = Array.isArray(body.errors) ? body.errors : [];
    const errorCode = str(body.error_code) ?? '';
    if (gqlErrors.length > 0 || errorCode) {
      const complexity = parseComplexityRetryMs(
        gqlErrors.length > 0
          ? gqlErrors
          : [{ error_code: errorCode, message: str(body.error_message) }],
      );
      if (complexity.isComplexity) {
        const retryAfter =
          complexity.retryAfterMs ?? parseRetryAfter(resp.headers.get('Retry-After'), now());
        const decision = decideRetry({ status: 429, attempt, retryAfter });
        if (deps.maxWaitMs !== undefined && decision.delayMs > deps.maxWaitMs) {
          throw new RateLimitRetryError(
            'monday',
            decision.delayMs,
            'Monday ComplexityException backoff',
          );
        }
        if (!decision.retry) {
          throw new Error(`Monday.com ComplexityException exhausted retries (${attempt})`);
        }
        retries.push(`ComplexityException: ${decision.reason}`);
        await sleep(decision.delayMs);
        continue;
      }
      const firstMsg =
        str(asObj(gqlErrors[0]).message) ?? str(body.error_message) ?? 'GraphQL error';
      if (
        /not\s*authenticated|unauthorized|invalid\s*token/i.test(firstMsg) ||
        /UNAUTHORIZED/i.test(errorCode)
      ) {
        throw new ConnectorAuthError('monday', 401, `Monday.com rejected API token: ${firstMsg}`);
      }
      throw new Error(`Monday.com GraphQL error: ${firstMsg}`);
    }
    return { data: asObj(body.data), retries };
  }
}

export async function fetchMondayViewer(apiKey: string, deps: MondayRequestDeps = {}) {
  const query = 'query MondayViewer { me { id name email account { id name slug } } }';
  const { data } = await mondayGraphqlRequest(apiKey, query, {}, deps);
  const me = asObj(data.me);
  const id = str(me.id);
  if (!id)
    throw new ConnectorAuthError('monday', 401, 'Monday.com viewer probe returned no user id');
  const acct = asObj(me.account);
  return {
    userId: id,
    userName: str(me.name) ?? null,
    userEmail: str(me.email) ?? null,
    accountId: str(acct.id) ?? null,
    accountName: str(acct.name) ?? null,
    accountSlug: str(acct.slug) ?? null,
  };
}

export async function fetchMondayBoardsManifest(
  apiKey: string,
  deps: MondayRequestDeps = {},
): Promise<{
  boards: MondayBoardMeta[];
  sourceTotals: { items: number; grants: number; contacts: number };
  retries: string[];
}> {
  const query =
    'query MondayBoardsManifest { boards(limit: 50) { id name items_count columns { id title type } } }';
  const { data, retries } = await mondayGraphqlRequest(apiKey, query, {}, deps);
  const rawBoards = Array.isArray(data.boards) ? data.boards : [];
  const boards: MondayBoardMeta[] = [];
  let items = 0;
  let grants = 0;
  let contacts = 0;
  for (const rb of rawBoards) {
    const b = asObj(rb);
    const id = str(b.id);
    if (!id) continue;
    const name = str(b.name) ?? `Board ${id}`;
    const itemsCount =
      typeof b.items_count === 'number' && Number.isFinite(b.items_count) && b.items_count >= 0
        ? Math.floor(b.items_count)
        : 0;
    const columns: MondayColumnMeta[] = (Array.isArray(b.columns) ? b.columns : [])
      .map((rc) => {
        const c = asObj(rc);
        return { id: str(c.id) ?? '', title: str(c.title) ?? '', type: str(c.type) ?? 'text' };
      })
      .filter((c) => Boolean(c.id));
    const kind = classifyMondayBoard(name, columns);
    boards.push({ id, name, itemsCount, columns, kind });
    items += itemsCount;
    if (kind === 'grant') grants += itemsCount;
    else contacts += itemsCount;
  }
  return { boards, sourceTotals: { items, grants, contacts }, retries };
}

export async function fetchMondayItemsPage(
  apiKey: string,
  boardId: string,
  cursor: string | null,
  limit = MONDAY_PAGE_LIMIT,
  deps: MondayRequestDeps = {},
): Promise<{ items: MondayRawItem[]; nextCursor: string | null; retries: string[] }> {
  const query =
    'query MondayBoardItemsPage($boardId: [ID!]!, $limit: Int!, $cursor: String) { ' +
    'boards(ids: $boardId) { id name items_page(limit: $limit, cursor: $cursor) { ' +
    'cursor items { id name updated_at column_values { id type text value } } } } }';
  const { data, retries } = await mondayGraphqlRequest(
    apiKey,
    query,
    { boardId: [boardId], limit, cursor },
    deps,
  );
  const firstBoard = asObj((Array.isArray(data.boards) ? data.boards : [])[0]);
  const pageObj = asObj(firstBoard.items_page ?? data.next_items_page);
  const items = (Array.isArray(pageObj.items) ? pageObj.items : []) as MondayRawItem[];
  const nextCursor = str(pageObj.cursor) ?? null;
  return { items, nextCursor, retries };
}
