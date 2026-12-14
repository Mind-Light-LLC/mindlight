/**
 * Browser API client for the `workspace-genesis` Edge function.
 *
 * Pre-validates request inputs so empty descriptions never hit the network,
 * strips sheet payloads to column headers and types only (never cell values),
 * maps every Edge error code to the closed `GenesisErrorCode` union, and parses
 * every successful reply through `parseGenesisResponse`.
 */

import {
  GENESIS_ERROR_CODES,
  GENESIS_MAX_DESCRIPTION,
  parseGenesisResponse,
  type GenesisErrorCode,
  type GenesisProposeRequest,
  type GenesisResponseV1,
  type GenesisSheetSummary,
} from '@lib/workspaceGenesis';
import { api } from '../../client';

interface InvokeResult {
  data: unknown;
  error: { message?: string; context?: Response } | null;
}

interface FunctionsClient {
  functions: {
    invoke(name: string, options: { body: Record<string, unknown> }): Promise<InvokeResult>;
  };
}

interface GenesisWireBody {
  ok?: unknown;
  error?: unknown;
  proposal?: unknown;
}

export type GenesisProposeOutcome =
  { ok: true; proposal: GenesisResponseV1 } | { ok: false; error: GenesisErrorCode };

const ERROR_CODE_SET = new Set<string>(GENESIS_ERROR_CODES);

function functionsClient(): FunctionsClient {
  return api.supabase as unknown as FunctionsClient;
}

function toGenesisErrorCode(code: unknown): GenesisErrorCode {
  return typeof code === 'string' && ERROR_CODE_SET.has(code)
    ? (code as GenesisErrorCode)
    : 'unavailable';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function unwrapBody(
  data: unknown,
  error: { message?: string; context?: Response } | null,
): Promise<GenesisWireBody | null> {
  if (isPlainObject(data)) return data as GenesisWireBody;
  const ctx = error?.context;
  if (!ctx || typeof ctx.json !== 'function') return null;
  try {
    const readable = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
    const parsed: unknown = await readable.json();
    return isPlainObject(parsed) ? (parsed as GenesisWireBody) : null;
  } catch {
    return null;
  }
}

function sanitizeSheet(sheet: GenesisSheetSummary | null): Record<string, unknown> | null {
  if (!sheet) return null;
  return {
    fileName: sheet.fileName,
    sheetName: sheet.sheetName,
    rowCount: sheet.rowCount,
    columns: sheet.columns.map((col) => ({
      header: col.header,
      type: col.type,
    })),
  };
}

async function propose(input: GenesisProposeRequest): Promise<GenesisProposeOutcome> {
  const nonprofitId = input.nonprofitId.trim();
  const description = input.description.trim();
  if (!nonprofitId || !description || description.length > GENESIS_MAX_DESCRIPTION) {
    return { ok: false, error: 'invalid_request' };
  }

  const body: Record<string, unknown> = {
    nonprofitId,
    description,
    sheet: sanitizeSheet(input.sheet),
    catalogKeys: [...input.catalogKeys],
  };

  try {
    const response = await functionsClient().functions.invoke('workspace-genesis', { body });
    const payload = await unwrapBody(response.data, response.error);
    if (response.error || !payload || payload.ok !== true) {
      return { ok: false, error: toGenesisErrorCode(payload?.error) };
    }
    const parsed = parseGenesisResponse(payload.proposal, { catalogKeys: input.catalogKeys });
    if (!parsed.ok) {
      return { ok: false, error: 'invalid_proposal' };
    }
    return { ok: true, proposal: parsed.value };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}

export const workspaceGenesisApi = { propose };
