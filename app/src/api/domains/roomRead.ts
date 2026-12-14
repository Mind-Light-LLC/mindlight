/**
 * Shared result, error and card-state shapes for the four rooms (Cases, Verification,
 * Financials payment cards, Auditing), plus the row readers their domains parse with.
 * Tables: supabase/migrations/20261118074855_case_management_core.sql.
 */
import { getCurrentUserId } from './entityCreation';

export type RoomErrorCode =
  | 'invalid_input'
  | 'not_available'
  | 'forbidden'
  | 'not_found'
  | 'proof_locked'
  | 'conflict'
  | 'unexpected_shape'
  | 'database';

export interface RoomError {
  code: RoomErrorCode;
  message: string;
}

export interface RoomResult<T> {
  data: T | null;
  error: RoomError | null;
}

/** What a card draws. `stale` keeps showing the last good data and says it may be out of date. */
export type RoomReadState = 'loading' | 'empty' | 'failed' | 'stale' | 'ready';

export interface RoomRead<T> {
  state: RoomReadState;
  data: T | null;
  error: RoomError | null;
  fetchedAt: string | null;
}

export const ROOM_STALE_AFTER_MS = 5 * 60 * 1000;

export function roomOk<T>(data: T): RoomResult<T> {
  return { data, error: null };
}

export function roomFail<T>(code: RoomErrorCode, message: string): RoomResult<T> {
  return { data: null, error: { code, message } };
}

const NOT_AVAILABLE = new Set(['42P01', 'PGRST205', 'PGRST202', '42883', '42703', 'PGRST204']);
const PROOF_LOCK = /approved, unexpired eligibility receipt/;
const GUARD_MESSAGE = /^[a-z_]+: (.+)$/;

function guardSentence(message: string): string | null {
  const match = GUARD_MESSAGE.exec(message);
  if (!match) return null;
  const text = match[1].trim();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** Maps a PostgREST or Postgres error to a room error. Guard trigger messages are passed through. */
export function roomFailureFrom(error: unknown, subject: string): RoomError {
  const record =
    typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === 'string' ? record.code : '';
  const message = typeof record.message === 'string' ? record.message : '';
  const guard = guardSentence(message);
  if (NOT_AVAILABLE.has(code)) {
    return { code: 'not_available', message: `${subject} is not available yet.` };
  }
  if (code === '42501') {
    return { code: 'forbidden', message: guard ?? `You do not have access to ${subject}.` };
  }
  if (code === 'PGRST116') return { code: 'not_found', message: `${subject} was not found.` };
  if (code === '23514' && PROOF_LOCK.test(message)) {
    return { code: 'proof_locked', message: guard ?? 'This payment needs valid proof first.' };
  }
  if (code === '23514' || code === '23505' || code === '23503') {
    return { code: 'conflict', message: guard ?? `${subject} could not be saved as it is.` };
  }
  return { code: 'database', message: `${subject} could not be reached. Try again.` };
}

export interface RoomReadInput<T> {
  loading: boolean;
  /** The last good data, kept across a failed refetch. */
  data: T | null;
  error: RoomError | null;
  fetchedAt: string | null;
  now?: Date;
  staleAfterMs?: number;
  isEmpty?: (data: T) => boolean;
}

function defaultIsEmpty(data: unknown): boolean {
  return Array.isArray(data) && data.length === 0;
}

/** One read's card state. Old data, or a failed refetch over good data, reads as stale. */
export function roomReadOf<T>(input: RoomReadInput<T>): RoomRead<T> {
  const { data, error, fetchedAt } = input;
  if (data === null) {
    return { state: error ? 'failed' : 'loading', data: null, error, fetchedAt };
  }
  const now = (input.now ?? new Date()).getTime();
  const fetched = fetchedAt ? Date.parse(fetchedAt) : Number.NaN;
  const old =
    !Number.isFinite(fetched) || now - fetched > (input.staleAfterMs ?? ROOM_STALE_AFTER_MS);
  if (error || old) return { state: 'stale', data, error, fetchedAt };
  const empty = (input.isEmpty ?? defaultIsEmpty)(data);
  return { state: empty ? 'empty' : 'ready', data, error: null, fetchedAt };
}

// Row readers. Each throws ShapeError, which parseRows and parseOne turn into null.

export type Row = Readonly<Record<string, unknown>>;

class ShapeError extends Error {}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Refuses the row; parseRows and parseOne turn this into an unexpected_shape result. */
export function shapeFail(key: string): never {
  throw new ShapeError(key);
}

export function reqStr(row: Row, key: string): string {
  const value = row[key];
  if (typeof value === 'string' && value.length > 0) return value;
  throw new ShapeError(key);
}

export function optStr(row: Row, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  throw new ShapeError(key);
}

export function optNum(row: Row, key: string): number | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num === 'number' && Number.isFinite(num)) return num;
  throw new ShapeError(key);
}

export function reqNum(row: Row, key: string): number {
  const value = optNum(row, key);
  if (value === null) throw new ShapeError(key);
  return value;
}

export function reqBool(row: Row, key: string): boolean {
  const value = row[key];
  if (typeof value === 'boolean') return value;
  throw new ShapeError(key);
}

export function oneOf<T extends string>(row: Row, key: string, values: readonly T[]): T {
  const value = row[key];
  const match = values.find((candidate) => candidate === value);
  if (match === undefined) throw new ShapeError(key);
  return match;
}

/** A to-one embed: an object, null when hidden by RLS, or a one-item array. */
export function optEmbed(row: Row, key: string): Row | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.length === 1 && isRow(value[0])) return value[0];
    throw new ShapeError(key);
  }
  if (isRow(value)) return value;
  throw new ShapeError(key);
}

export function parseRows<T>(rows: unknown, parse: (row: Row) => T): T[] | null {
  if (!Array.isArray(rows)) return null;
  const out: T[] = [];
  for (const row of rows) {
    const parsed = parseOne(row, parse);
    if (parsed === null) return null;
    out.push(parsed);
  }
  return out;
}

export function parseOne<T>(row: unknown, parse: (row: Row) => T): T | null {
  if (!isRow(row)) return null;
  try {
    return parse(row);
  } catch (error) {
    if (error instanceof ShapeError) return null;
    throw error;
  }
}

export interface DbResponse {
  data: unknown;
  error: unknown;
}

export async function readRows<T>(
  subject: string,
  response: PromiseLike<DbResponse>,
  parse: (row: Row) => T,
): Promise<RoomResult<T[]>> {
  const res = await response;
  if (res.error) return { data: null, error: roomFailureFrom(res.error, subject) };
  const rows = parseRows(res.data ?? [], parse);
  if (!rows) return roomFail('unexpected_shape', `${subject} came back in an unexpected shape.`);
  return roomOk(rows);
}

export async function readOne<T>(
  subject: string,
  response: PromiseLike<DbResponse>,
  parse: (row: Row) => T,
): Promise<RoomResult<T>> {
  const res = await response;
  if (res.error) return { data: null, error: roomFailureFrom(res.error, subject) };
  if (res.data === null || res.data === undefined) {
    return roomFail('not_found', `${subject} was not found.`);
  }
  const row = parseOne(res.data, parse);
  if (!row) return roomFail('unexpected_shape', `${subject} came back in an unexpected shape.`);
  return roomOk(row);
}

/** First blank id, as an invalid_input result, or null when every id is present. */
export function missingInput<T>(values: Record<string, unknown>): RoomResult<T> | null {
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== 'string' || !value.trim()) {
      return roomFail('invalid_input', `A ${name} is required.`);
    }
  }
  return null;
}

/** The signed-in user, or a forbidden result. Every insert stamps it; RLS checks it. */
export async function currentUserOr<T>(): Promise<{ userId: string } | { fail: RoomResult<T> }> {
  const userId = await getCurrentUserId();
  if (typeof userId === 'string' && userId) return { userId };
  return { fail: roomFail('forbidden', 'Sign in again to make this change.') };
}
