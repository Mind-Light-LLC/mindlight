import { api } from '../../client';
import { TaskBankError } from '../taskBank';

/**
 * Narrow client seam for the not-yet-generated layout store tables
 * (20261008211931_widget_layout_store.sql): one localized cast, no `any`, as
 * taskBankApi does. Remove it when `npm run types:supabase` regenerates.
 */

export interface DbError {
  message: string;
  code?: string;
  details?: string | null;
}
export interface DbResult {
  data: unknown;
  error: DbError | null;
}
export interface Query extends PromiseLike<DbResult> {
  select(columns: string): Query;
  eq(column: string, value: string | number | boolean): Query;
  is(column: string, value: null): Query;
  in(column: string, values: readonly string[]): Query;
  gte(column: string, value: string): Query;
  lt(column: string, value: string): Query;
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): Query;
  limit(count: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
  single(): PromiseLike<DbResult>;
}
interface Table {
  select(columns: string): Query;
  insert(rows: Record<string, unknown> | Record<string, unknown>[]): Query;
  update(patch: Record<string, unknown>): Query;
  delete(): Query;
}
interface WidgetClient {
  from(table: string): Table;
  auth: {
    getSession?(): Promise<{
      data: { session: { user?: { id?: string } | null } | null };
      error?: unknown;
    }>;
    getUser?(): Promise<{ data: { user: { id: string } | null }; error?: unknown }>;
  };
}

export function db(): WidgetClient {
  return api.supabase as unknown as WidgetClient;
}

export function dbFailure(error: DbError, fallback: string): TaskBankError {
  const code = error.code === '42501' ? 'forbidden' : 'database';
  return new TaskBankError(error.message || fallback, code, error.details ?? error.code ?? null);
}

export function shapeFailure(what: string): TaskBankError {
  return new TaskBankError(`The ${what} came back in an unexpected shape.`, 'unexpected_shape');
}

export function invalid(message: string, details: string | null = null): TaskBankError {
  return new TaskBankError(message, 'invalid_input', details);
}

/**
 * An UPDATE or DELETE that RLS filters out returns no rows and no error. A
 * write that touched nothing is reported, never read as success.
 */
export function noRowsTouched(what: string): TaskBankError {
  return new TaskBankError(
    `${what} was refused: the widget is not there, or changing it needs the person who added it or an owner, founder, executive director or admin.`,
    'forbidden',
  );
}

export async function currentUserId(): Promise<string | null> {
  const auth = db().auth;
  if (typeof auth?.getSession === 'function') {
    const res = await auth.getSession();
    if (res.error) return null;
    return res.data?.session?.user?.id ?? null;
  }
  if (typeof auth?.getUser === 'function') {
    const res = await auth.getUser();
    if (res.error) return null;
    return res.data?.user?.id ?? null;
  }
  return null;
}

export function signedOut(action: string): TaskBankError {
  return new TaskBankError(`Sign in to ${action}.`, 'signed_out');
}
