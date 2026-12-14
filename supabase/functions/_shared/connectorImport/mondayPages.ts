/**
 * Monday.com chunked continuation source (Edge / Deno runtime).
 *
 * Reads the encrypted Monday API token from `connector_credentials`, queries
 * the `boards` manifest (`source_totals`), walks `items_page` cursors across
 * boards within each `WORK_WINDOW_MS` slice, writes grants and contacts per
 * page immediately, and quarantines malformed items with explicit reasons.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { constituentRow, type RowContext } from '../adapters/mappers/rows.ts';
import { persistGrantApplications } from '../adapters/specDrivenGrantPersistence.ts';
import { loadConnectorTokens } from '../connectorCredentials.ts';
import { decryptToken } from '../encryption.ts';
import {
  type ContactRowsClient,
  planContactRowWrites,
  writeContactRows,
} from '../importIdentity.ts';
import {
  cleanMondayApiKey,
  fetchMondayBoardsManifest,
  fetchMondayItemsPage,
  MONDAY_PAGE_LIMIT,
  type MondayBoardMeta,
  type MondayRequestDeps,
  projectMondayBoardItems,
} from './mondayGraphql.ts';
import {
  type ChunkedConnectorSliceSource,
  type ChunkedSlicePageInput,
  type ChunkedSlicePageOutcome,
  ConnectorAuthError,
  type ImportCursor,
} from './types.ts';

const ROLLUP_COLS = ['total_given', 'gift_count', 'first_gift_date', 'last_gift_date'];

export interface MondaySliceDeps extends MondayRequestDeps {
  loadApiKey?: (nonprofitId: string) => Promise<string | null>;
  pageSize?: number;
}

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

export function createMondaySliceSource(
  client: SupabaseClient,
  deps: MondaySliceDeps = {},
): ChunkedConnectorSliceSource {
  const maxWaitMs = deps.maxWaitMs ?? 5_000;
  const pageSize = deps.pageSize ?? MONDAY_PAGE_LIMIT;
  let cachedBoardsByOrg = new Map<string, MondayBoardMeta[]>();

  async function resolveApiKey(nonprofitId: string): Promise<string> {
    if (deps.loadApiKey) {
      const k = await deps.loadApiKey(nonprofitId);
      if (!k || !cleanMondayApiKey(k)) {
        throw new ConnectorAuthError('monday', 401, 'No Monday.com API token saved');
      }
      return cleanMondayApiKey(k);
    }
    const tokens = await loadConnectorTokens(client, nonprofitId, 'monday');
    const sealed = str(asObj(tokens?.extra).apiKey);
    if (!sealed) {
      throw new ConnectorAuthError('monday', 401, 'No Monday.com API token saved');
    }
    return cleanMondayApiKey(await decryptToken(sealed));
  }

  async function ensureBoards(
    nonprofitId: string,
    apiKey: string,
    signal: AbortSignal,
  ): Promise<{
    boards: MondayBoardMeta[];
    sourceTotals: { items: number; grants: number; contacts: number };
  }> {
    const manifest = await fetchMondayBoardsManifest(apiKey, { ...deps, maxWaitMs, signal });
    cachedBoardsByOrg.set(nonprofitId, manifest.boards);
    return { boards: manifest.boards, sourceTotals: manifest.sourceTotals };
  }

  return {
    provider: 'monday',

    async fetchManifest({ nonprofitId, signal }) {
      const apiKey = await resolveApiKey(nonprofitId);
      const { sourceTotals } = await ensureBoards(nonprofitId, apiKey, signal);
      const estimatedSlices = Math.max(1, Math.ceil(sourceTotals.items / (pageSize * 5)));
      return { sourceTotals, estimatedSlices };
    },

    async processPage(input: ChunkedSlicePageInput): Promise<ChunkedSlicePageOutcome> {
      const { nonprofitId, connectorId, runId, cursor, nowIso, signal } = input;
      const apiKey = await resolveApiKey(nonprofitId);
      let boards = cachedBoardsByOrg.get(nonprofitId);
      let manifestTotals: Record<string, number> | undefined;
      if (!boards) {
        const loaded = await ensureBoards(nonprofitId, apiKey, signal);
        boards = loaded.boards;
        manifestTotals = loaded.sourceTotals;
      }

      const boardIndex = cursor.boardIndex ?? 0;
      if (boardIndex >= boards.length) {
        return {
          nextCursor: null,
          countsDelta: {},
          quarantined: [],
          ...(manifestTotals ? { sourceTotals: manifestTotals } : {}),
        };
      }

      const board = boards[boardIndex];
      const page = await fetchMondayItemsPage(apiKey, board.id, cursor.cursor ?? null, pageSize, {
        ...deps,
        maxWaitMs,
        signal,
      });

      const projected = projectMondayBoardItems(board, page.items);
      const ctx: RowContext = { nonprofitId, connectorId, runId, now: nowIso };

      const grantsWritten = await persistGrantApplications(client, ctx, 'monday', projected.grants);

      let contactsWritten = 0;
      if (projected.constituents.length > 0) {
        const rows = projected.constituents.map((c) => {
          const row = constituentRow(c, ctx, 'monday');
          for (const col of ROLLUP_COLS) delete row[col];
          return row;
        });
        const extIds = projected.constituents.map((c) => c.external_id);
        const { data: knownRows, error } = await client
          .from('crm_contacts')
          .select('id, external_id:raw_data->>external_id')
          .eq('nonprofit_id', nonprofitId)
          .eq('connector_id', connectorId)
          .in('raw_data->>external_id', extIds);
        if (error) throw new Error(`Monday contact lookup failed: ${error.message}`);
        const existing = new Map<string, string>();
        for (const kr of Array.isArray(knownRows) ? knownRows : []) {
          const ko = asObj(kr);
          const id = str(ko.id);
          const ext = str(ko.external_id);
          if (id && ext) existing.set(ext, id);
        }
        const plan = planContactRowWrites(
          rows,
          (row) => str(asObj(row.raw_data).external_id),
          existing,
        );
        await writeContactRows(client as unknown as ContactRowsClient, plan, 'Monday.com');
        contactsWritten = rows.length;
      }

      let nextCursor: ImportCursor | null = null;
      if (page.nextCursor && page.items.length > 0) {
        nextCursor = {
          phase: 'boards',
          page: cursor.page + 1,
          cursor: page.nextCursor,
          boardIndex,
          boardId: board.id,
        };
      } else if (boardIndex + 1 < boards.length) {
        const nextBoard = boards[boardIndex + 1];
        nextCursor = {
          phase: 'boards',
          page: 0,
          cursor: null,
          boardIndex: boardIndex + 1,
          boardId: nextBoard.id,
        };
      } else {
        nextCursor = null;
      }

      return {
        nextCursor,
        countsDelta: {
          donors: contactsWritten,
          grants: grantsWritten,
          items: contactsWritten + grantsWritten,
        },
        quarantined: projected.quarantined,
        ...(manifestTotals ? { sourceTotals: manifestTotals } : {}),
      };
    },
  };
}
