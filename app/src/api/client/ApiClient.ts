import { supabase } from '@lib/supabaseClient';
import { executeWithResilience, getCachedData } from '@lib/connectionResilience';
import imageCompression from 'browser-image-compression';
import { trackFileUpload } from '@lib/usageTracker';
import { BLOCKED_UPLOAD_TYPES } from '@lib/uploadGuard';
import { ApiClientBase } from './ApiClientBase';
import { probeSize, resolveBound, trimToBound, warnOnOverflow } from './queryBounds';
import { TABLE_SCHEMAS } from './tableSchemas';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT UNIFIED API CLIENT
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Single source of truth for ALL data access in the platform.
 *
 * Pillars:
 *   1. Validation  — Schema-based input validation before writes
 *   2. Resilience   — Retry with exponential backoff + localStorage fallback
 *   3. Telemetry    — Centralized logging for all operations
 *   4. Normalization — Consistent { data, error, count } return shape
 *
 * Rules:
 *   - Components NEVER import supabaseClient directly
 *   - All CRUD flows through this client
 *   - Edge Functions are invoked via api.invoke()
 *   - RPC calls use api.rpc()
 *
 * Infrastructure (invoke, rpc, validation, telemetry, error handling) lives on
 * the `ApiClientBase` superclass.
 */

export class ApiClient extends ApiClientBase {
  // ─── Core CRUD ────────────────────────────────────────────────────

  /**
   * Fetch a single record by ID.
   * @param {string} table - Supabase table name
   * @param {string} id - Row UUID
   * @param {object} options - { select, column }
   */
  async get(table: string, id: string | number, options: Record<string, any> = {}) {
    try {
      const select = options.select || '*';
      const column = options.column || 'id';

      const { data, error } = await (supabase as any)
        .from(table as any)
        .select(select)
        .eq(column as any, id)
        .single();

      if (error) throw error;
      return { data, error: null };
    } catch (error) {
      this._handleError(error, `GET ${table}:${id}`);
      return { data: null, error };
    }
  }

  /**
   * List/search records with filters, sorting, and pagination.
   *
   * BOUNDED BY DEFAULT. A call that names no `limit` gets `DEFAULT_MAX_ROWS`
   * rather than the whole table, and `hasMore` reports when that bit. See
   * `queryBounds.ts` for why the default is high rather than page-sized.
   *
   * @param {string} table
   * @param {object} filters - Key-value pairs or operator objects
   * @param {object} options - { select, orderBy, ascending, limit, offset, count, not, unbounded }
   * @returns {{ data, error, count, hasMore }}
   */
  async list(table: string, filters: Record<string, any> = {}, options: Record<string, any> = {}) {
    try {
      const bound = resolveBound(options);
      const select = options.select || '*';
      let query = (supabase as any)
        .from(table as any)
        .select(select, { count: options.count || null });

      // Apply filters
      query = this._applyFilters(query, filters);

      // Apply NOT filters: { column: value } means .not(column, 'is', value)
      if (options.not) {
        Object.entries(options.not).forEach(([key, value]) => {
          query = query.not(key, 'is', value);
        });
      }

      // Sorting
      if (options.orderBy) {
        query = query.order(options.orderBy, { ascending: options.ascending ?? false });
      }

      // Pagination. One row past the bound is requested so `hasMore` can be
      // answered without a second count query; it is trimmed off below.
      const probe = probeSize(bound);
      if (probe !== null) {
        query =
          bound.offset > 0
            ? query.range(bound.offset, bound.offset + probe - 1)
            : query.limit(probe);
      } else if (bound.offset > 0) {
        query = query.range(bound.offset, Number.MAX_SAFE_INTEGER);
      }

      const { data, error, count } = await query;
      if (error) throw error;

      const { rows, hasMore } = trimToBound(data || [], bound);
      warnOnOverflow(table, bound, hasMore);

      return { data: rows, error: null, count, hasMore };
    } catch (error) {
      this._handleError(error, `LIST ${table}`);
      return { data: [], error, count: 0, hasMore: false };
    }
  }

  /**
   * Insert a new record with validation.
   */
  async create(table: string, payload: any) {
    try {
      this._validate(table, payload);

      const { data, error } = await (supabase as any)
        .from(table as any)
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      this._log('CREATE', table, { id: data.id });

      return { data, error: null };
    } catch (error) {
      this._handleError(error, `CREATE ${table}`);
      return { data: null, error };
    }
  }

  /**
   * Upsert a record (insert or update on conflict).
   */
  async upsert(table: string, payload: any, options: Record<string, any> = {}) {
    try {
      this._validate(table, payload, true);

      const { data, error } = await (supabase as any)
        .from(table as any)
        .upsert(payload, { onConflict: options.onConflict || 'id' })
        .select()
        .single();

      if (error) throw error;
      this._log('UPSERT', table, { id: data?.id });

      return { data, error: null };
    } catch (error) {
      this._handleError(error, `UPSERT ${table}`);
      return { data: null, error };
    }
  }

  /**
   * Insert a record (fire-and-forget, no validation, no .select()).
   * Used for analytics, audit logs, etc.
   */
  async insert(table: string, payload: any) {
    try {
      if (!supabase) return { error: null };
      const rows = Array.isArray(payload) ? payload : [payload];
      // supabase-js resolves failures into { error } rather than throwing, so
      // the result must be checked or failures are 100% invisible.
      const { error } = await (supabase as any).from(table as any).insert(rows);
      if (error) {
        console.warn(`[API] insert ${table} failed (non-blocking):`, error.message);
        return { error };
      }
      return { error: null };
    } catch (error) {
      // Swallow — fire-and-forget
      console.warn(`[API] insert ${table} failed (non-blocking):`, error.message);
      return { error };
    }
  }

  /**
   * Update a record by ID with validation.
   */
  async update(
    table: string,
    id: string | number,
    payload: any,
    options: Record<string, any> = {},
  ) {
    try {
      this._validate(table, payload, true);
      const column = options.column || 'id';

      const { data, error } = await (supabase as any)
        .from(table as any)
        .update(payload)
        .eq(column, id)
        .select()
        .single();

      if (error) throw error;
      this._log('UPDATE', table, { id });

      return { data, error: null };
    } catch (error) {
      this._handleError(error, `UPDATE ${table}:${id}`);
      return { data: null, error };
    }
  }

  /**
   * Update records matching a compound filter (no .single(), no .select()).
   * Used for bulk updates like `update volunteer_logs set status='verified' where id=X`.
   */
  async updateWhere(table: string, filters: Record<string, any> = {}, payload: any = {}) {
    try {
      let query = (supabase as any).from(table as any).update(payload);
      query = this._applyFilters(query, filters);
      const { error } = await query;
      if (error) throw error;
      this._log('UPDATE_WHERE', table, { filters });
      return { error: null };
    } catch (error) {
      this._handleError(error, `UPDATE_WHERE ${table}`);
      return { error };
    }
  }

  /**
   * Delete a record by ID.
   */
  async delete(table: string, id: string | number, options: Record<string, any> = {}) {
    try {
      const column = options.column || 'id';
      let query = (supabase as any)
        .from(table as any)
        .delete()
        .eq(column, id);

      // Support compound deletes: deleteWhere adds extra eq filters
      if (options.extraFilters) {
        query = this._applyFilters(query, options.extraFilters);
      }

      const { error } = await query;
      if (error) throw error;
      this._log('DELETE', table, { id });

      return { error: null };
    } catch (error) {
      this._handleError(error, `DELETE ${table}:${id}`);
      return { error };
    }
  }

  // ─── Advanced Queries ─────────────────────────────────────────────

  /**
   * Execute a raw query builder function against a table.
   * For complex queries that don't fit the standard CRUD pattern.
   *
   * Usage:
   *   api.query('nonprofits', (q: any) => q
   *     .select('id, name')
   *     .eq('status', 'active')
   *     .not('latitude', 'is', null)
   *     .order('name')
   *     .limit(10)
   *   );
   */
  async query(table: string, builderFn: (q: any) => any, options: Record<string, any> = {}) {
    try {
      const bound = resolveBound(options);
      const countOption = options.count || null;
      let query = (supabase as any)
        .from(table as any)
        .select(options.select || '*', { count: countOption });

      // The default bound is applied BEFORE the builder runs, so a builder that
      // sets its own .limit() or .range() overrides it (PostgREST takes the last
      // one set). That keeps every existing explicit bound working untouched,
      // and only supplies one where the caller named none.
      //
      // Unlike `list`, this path NEVER trims the result. It cannot see whether
      // the builder replaced the limit, so trimming here could discard rows a
      // caller explicitly asked for, which is exactly the silent-wrong-number
      // failure this whole change exists to prevent. `hasMore` is therefore
      // "at least this many" rather than exact, and that is the honest reading.
      if (bound.limit !== null) query = query.limit(bound.limit);

      query = builderFn(query);

      const { data, error, count } = await query;
      if (error) throw error;

      const rows = data || [];
      const hasMore = bound.limit !== null && rows.length >= bound.limit;
      warnOnOverflow(table, bound, hasMore);

      return { data: rows, error: null, count, hasMore };
    } catch (error) {
      this._handleError(error, `QUERY ${table}`);
      return { data: [], error, count: 0, hasMore: false };
    }
  }

  /**
   * Execute a batch of queries in parallel (Promise.all).
   * Returns an array of { data, error } results.
   */
  async batch(queries: (Promise<any> | PromiseLike<any>)[]) {
    try {
      const results = await Promise.all(
        queries.map(async (q: any) => {
          try {
            const { data, error } = await q;
            return { data: data || null, error };
          } catch (error) {
            return { data: null, error };
          }
        }),
      );
      return results;
    } catch (error) {
      this._handleError(error, 'BATCH');
      return queries.map(() => ({ data: null, error }));
    }
  }

  // ─── Resilient Fetch (with retry + cache) ─────────────────────────

  /**
   * Fetch data with full resilience: retry, cache fallback, circuit breaker.
   * Pass `useCache: false` when the payload is too large for localStorage (e.g. full nonprofit list).
   *
   * @param {Function} fetchFn - Async function that returns data
   * @param {object} options - { cacheKey, maxRetries, useCache, onRetry }
   */
  async fetchResilient(
    fetchFn: (...args: any[]) => Promise<any>,
    options: Record<string, any> = {},
  ) {
    try {
      const result = await executeWithResilience(fetchFn, {
        maxRetries: options.maxRetries || 5,
        cacheKey: options.cacheKey,
        useCache: options.useCache ?? true,
        onRetry: options.onRetry,
      });

      return { data: result.data || [], fromCache: result.fromCache, error: null };
    } catch (error) {
      // Last resort: try cache directly (only when that fetch opted into localStorage)
      if (options.useCache !== false && options.cacheKey) {
        const cached = getCachedData(options.cacheKey);
        if (cached && Array.isArray(cached) && cached.length > 0) {
          console.warn('🆘 All retries failed, using stale cache');
          return { data: cached, fromCache: true, error: null };
        }
      }
      this._handleError(error, `RESILIENT_FETCH`);
      return { data: [], fromCache: false, error };
    }
  }

  // ─── Storage ──────────────────────────────────────────────────────

  /**
   * Upload a file to Supabase Storage.
   */
  async upload(
    bucket: string,
    path: string,
    file: File,
    options: Record<string, unknown> & {
      skipImageRecompress?: boolean;
      contentType?: string;
      upsert?: boolean;
      maxSize?: number;
    } = {},
  ) {
    try {
      const maxSize =
        typeof options.maxSize === 'number' && options.maxSize > 0
          ? options.maxSize
          : 10 * 1024 * 1024;
      if (file.size > maxSize) {
        const limitMb = Math.round(maxSize / (1024 * 1024));
        throw new Error(`File is too large. Please upload a file smaller than ${limitMb}MB.`);
      }

      // Central block on active-content types (SVG/HTML/etc.) for every upload
      // surface — these are stored-XSS vectors when served from public buckets.
      if (file.type && BLOCKED_UPLOAD_TYPES.includes(file.type.toLowerCase())) {
        throw new Error('This file type is not allowed.');
      }

      let fileToUpload = file;
      const skipRecompress = options.skipImageRecompress === true;

      // Automatically compress images before upload
      if (!skipRecompress && file.type.startsWith('image/')) {
        const compressOptions = {
          maxSizeMB: 0.8, // Target size ~800KB
          maxWidthOrHeight: 1920,
          useWebWorker: true,
          fileType: 'image/webp',
        };
        try {
          fileToUpload = await imageCompression(file, compressOptions);
          // Update content type if it was converted to webp
          options.contentType = fileToUpload.type;
        } catch (e) {
          console.warn('Image compression failed, falling back to original file', e);
        }
      }

      const { error } = await supabase.storage.from(bucket).upload(path, fileToUpload, {
        contentType: options.contentType || fileToUpload.type,
        upsert: Boolean(options.upsert),
      });

      if (error) throw error;

      const {
        data: { publicUrl },
      } = supabase.storage.from(bucket).getPublicUrl(path);

      // Track file upload for usage metrics
      if (this._nonprofitId && fileToUpload.size) {
        trackFileUpload(this._nonprofitId, fileToUpload.size);
      }

      return { url: publicUrl, error: null };
    } catch (error) {
      this._handleError(error, `UPLOAD ${bucket}/${path}`);
      return { url: null, error };
    }
  }
}

export const api = new ApiClient();
for (const [table, schema] of Object.entries(TABLE_SCHEMAS)) api.registerSchema(table, schema);
export default api;
