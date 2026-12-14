/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT API — CORE TYPE DEFINITIONS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Shared API client types for the unified `@api` layer.
 * Re-exported from `./client`; import from `@api` or `src/api/client` only as needed.
 */

/** Standard API response for single-record operations. */
export interface ApiResponse<T = unknown> {
  data: T | null;
  error: Error | null;
}

/** Standard API response for list operations. */
export interface ApiListResponse<T = unknown> {
  data: T[];
  error: Error | null;
  count?: number;
}

/** Resilient fetch response (includes cache indicator). */
export interface ResilientResponse<T = unknown> {
  data: T[];
  fromCache: boolean;
  error: Error | null;
}

/** Upload response (returns public URL). */
export interface UploadResponse {
  url: string | null;
  error: Error | null;
}

/** Operator object for advanced filtering. */
export interface FilterOperator {
  eq?: unknown;
  neq?: unknown;
  gt?: number | string;
  gte?: number | string;
  lt?: number | string;
  lte?: number | string;
  ilike?: string;
  in?: unknown[];
  is?: null | boolean;
}

/** Filter value — flat value, array (IN), or operator object. */
export type FilterValue = string | number | boolean | null | unknown[] | FilterOperator;

/** Filters object — column names to filter values. */
export type Filters = Record<string, FilterValue>;

/** Options for list queries. */
export interface ListOptions {
  select?: string;
  orderBy?: string;
  ascending?: boolean;
  limit?: number;
  offset?: number;
  count?: 'exact' | 'planned' | 'estimated';
  not?: Record<string, unknown>;
}

/** Options for get queries. */
export interface GetOptions {
  select?: string;
  column?: string;
}

/** Options for update queries. */
export interface UpdateOptions {
  column?: string;
}

/** Options for upsert queries. */
export interface UpsertOptions {
  onConflict?: string;
}

/** Options for delete queries. */
export interface DeleteOptions {
  column?: string;
  extraFilters?: Filters;
}

/** Options for resilient fetch. */
export interface ResilientOptions {
  cacheKey?: string;
  maxRetries?: number;
  useCache?: boolean;
  onRetry?: (attempt: number, delayMs: number) => void;
}

/** Validation schema for a table field. */
export interface FieldSchema {
  type?: 'number' | 'string' | 'boolean';
  required?: boolean;
  min?: number;
  max?: number;
}

/** Table validation schema. */
export type TableSchema = Record<string, FieldSchema>;

/**
 * Callback that receives Supabase `.from(...).select()` query builder instance and returns chained builder.
 * Kept loosely typed so it stays compatible across `@supabase/*` semver drift.
 */
export type QueryBuilder<_T = unknown> = (query: unknown) => unknown;
