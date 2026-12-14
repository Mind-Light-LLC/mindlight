import { supabase } from '@lib/supabaseClient';
import { copyEdgeInvokeDetails, setEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { correlationHeaders, newCorrelationId, recordFailedCall } from '@lib/monitoringFailedCalls';
import {
  patchInvokeErrorMetadata,
  isInvokeTransportError,
  extractEdgeFunctionErrorMessage,
  looksLikeRawLeak,
  getSessionToken,
} from './invokeHelpers';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT UNIFIED API CLIENT — BASE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Infrastructure layer: schema registration, edge-function invocation, RPC,
 * audit logging, validation, filtering, telemetry, and error handling.
 * CRUD and storage methods live on the `ApiClient` subclass.
 */

type FilterableQuery<TSelf> = {
  eq: (column: string, value: unknown) => TSelf;
  neq: (column: string, value: unknown) => TSelf;
  gt: (column: string, value: unknown) => TSelf;
  gte: (column: string, value: unknown) => TSelf;
  lt: (column: string, value: unknown) => TSelf;
  lte: (column: string, value: unknown) => TSelf;
  ilike: (column: string, pattern: string) => TSelf;
  in: (column: string, values: readonly unknown[]) => TSelf;
  is: (column: string, value: unknown) => TSelf;
};

export class ApiClientBase {
  schemas: Record<string, any>;
  telemetryEnabled: boolean;
  _nonprofitId?: string;

  constructor() {
    this.schemas = {};
    this.telemetryEnabled = true;
  }

  // ─── Schema Registration ──────────────────────────────────────────

  /**
   * Register a validation schema for a table.
   * Called once at import time in domain modules.
   */
  registerSchema(table: string, schema: any) {
    this.schemas[table] = schema;
  }

  /**
   * Call a Supabase RPC function.
   */
  async rpc(functionName: string, params: Record<string, any> = {}) {
    try {
      const { data, error } = await supabase.rpc(functionName, params);
      if (error) throw error;
      return { data, error: null };
    } catch (error) {
      this._handleError(error, `RPC ${functionName}`);
      return { data: null, error };
    }
  }

  /**
   * Invoke a Supabase Edge Function.
   *
   * @param functionName Name of the edge function to invoke.
   * @param payload      JSON body for the request.
   * @param options      Optional overrides. `accessToken` skips the internal
   *                     `auth.getSession()` lookup and uses the provided JWT
   *                     directly — required when invoking immediately after
   *                     `signUp`/`signIn`, because the Supabase client's
   *                     in-memory session hasn't yet propagated and
   *                     `getSession()` would otherwise return null.
   *                     `timeoutMs` caps how long the CALLER waits: past it the
   *                     result settles to `{data: null, error}` so a spinner
   *                     gated on this call always has an exit. The request
   *                     itself is not aborted and may still land server-side,
   *                     so only pass it where the call is idempotent or its
   *                     effect is re-verified afterwards (the create-account
   *                     readiness poll is the motivating case: one stalled
   *                     round-trip used to hold the whole chain open-ended).
   */
  async invoke(
    functionName: string,
    payload: any = {},
    options: { accessToken?: string | null; timeoutMs?: number } = {},
  ) {
    const timeoutMs = options.timeoutMs;
    if (typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0) {
      let timer: ReturnType<typeof setTimeout>;
      const ceiling = new Promise<{ data: null; error: Error }>((resolve) => {
        timer = setTimeout(() => {
          const err = new Error(
            `The ${functionName} service is taking too long to respond. Please retry.`,
          );
          this._handleError(err, `INVOKE ${functionName} (timeout ${timeoutMs}ms)`);
          resolve({ data: null, error: err });
        }, timeoutMs);
      });
      return Promise.race([
        this.invoke(functionName, payload, { accessToken: options.accessToken }),
        ceiling,
      ]).finally(() => clearTimeout(timer!));
    }
    // One id per call, meant for the x-correlation-id header on both transports
    // below so the edge event and the client event for one failure can be
    // joined. correlationHeaders() is empty until the edge CORS lists allow the
    // header (see monitoringFailedCalls.ts); the id still tags the client side.
    const correlationId = newCorrelationId();

    const invokeViaDirectFetch = async (authorizationToken?: string | null) => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !anonKey) {
        throw new Error('Supabase environment variables are missing.');
      }

      const response = await fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorizationToken || anonKey}`,
          apikey: anonKey,
          'x-client-info': 'mindlight-web',
          ...correlationHeaders(correlationId),
        },
        body: JSON.stringify(payload),
      });

      let responseBody: any = null;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }

      if (!response.ok) {
        const msg =
          (typeof responseBody?.error === 'string' && responseBody.error) ||
          (typeof responseBody?.message === 'string' && responseBody.message) ||
          `Edge Function ${functionName} failed.`;
        const err = new Error(msg);
        // Prefer the id the edge echoed: it is the one on the edge event.
        const echoedId =
          typeof responseBody?.correlation_id === 'string'
            ? responseBody.correlation_id
            : correlationId;
        setEdgeInvokeDetails(err, {
          functionName,
          status: response.status,
          path: `/functions/v1/${functionName}`,
          responseCode:
            typeof responseBody?.code === 'string'
              ? responseBody.code
              : typeof responseBody?.error_code === 'string'
                ? responseBody.error_code
                : undefined,
          correlationId: echoedId,
        });
        recordFailedCall({
          functionName,
          status: response.status,
          correlationId: echoedId,
          at: new Date().toISOString(),
        });
        throw err;
      }

      return { data: responseBody, error: null };
    };

    const normalizeGenericEdgeMessage = (raw: string | undefined): string => {
      const fallback = `The ${functionName} service returned an error. Please retry, or contact support@mindlight.studio if the problem persists.`;
      if (!raw) return fallback;
      if (looksLikeRawLeak(raw)) return fallback;
      // A narrative error the server wrote on purpose (e.g. "Grant title is
      // required") is safe to show. If in doubt the server should pre-map it.
      return raw;
    };

    try {
      const overrideToken = options.accessToken?.trim() || null;
      const sessionToken = overrideToken || (await getSessionToken());
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

      const { data, error } = await supabase.functions.invoke(functionName, {
        body: payload,
        headers: {
          Authorization: `Bearer ${sessionToken || anonKey}`,
          ...correlationHeaders(correlationId),
        },
      });

      if (!error) return { data, error: null };

      const unwrapped = await extractEdgeFunctionErrorMessage(error);
      if (unwrapped) {
        const friendly = new Error(normalizeGenericEdgeMessage(unwrapped));
        patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
        this._handleError(friendly, `INVOKE ${functionName}`);
        return { data: null, error: friendly };
      }

      const hasHttpResponseStatus =
        typeof (error as { context?: { status?: unknown } } | null | undefined)?.context?.status ===
        'number';

      // Only retry via direct fetch on transport-level failures where no HTTP
      // status response was received; re-POSTing after an HTTP 429/5xx response
      // triggers 2x double-POST storms.
      if (
        !hasHttpResponseStatus &&
        (isInvokeTransportError(error) ||
          /non[- ]?2xx/i.test(error?.message || '') ||
          error?.name === 'FunctionsHttpError')
      ) {
        try {
          return await invokeViaDirectFetch(sessionToken);
        } catch (fallbackError: any) {
          const friendly = new Error(
            normalizeGenericEdgeMessage(fallbackError?.message || error?.message),
          );
          copyEdgeInvokeDetails(fallbackError, friendly);
          patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
          this._handleError(friendly, `INVOKE ${functionName} (fallback)`);
          return { data: null, error: friendly };
        }
      }

      const friendly = new Error(normalizeGenericEdgeMessage(error?.message));
      patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
      this._handleError(friendly, `INVOKE ${functionName}`);
      return { data: null, error: friendly };
    } catch (error: any) {
      const friendly = new Error(normalizeGenericEdgeMessage(error?.message));
      copyEdgeInvokeDetails(error, friendly);
      patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
      this._handleError(friendly, `INVOKE ${functionName}`);
      return { data: null, error: friendly };
    }
  }

  /**
   * Set the active nonprofit ID for usage tracking.
   * Called by dashboard context when a nonprofit is selected.
   */
  setNonprofitContext(nonprofitId: string) {
    this._nonprofitId = nonprofitId;
  }

  // ─── Internal Helpers ─────────────────────────────────────────────

  /**
   * Apply filters to a Supabase query builder.
   * Supports: flat values, arrays (IN), operator objects, 'in' operator.
   */
  _applyFilters<TQuery extends FilterableQuery<TQuery>>(
    query: TQuery,
    filters: Record<string, unknown>,
  ): TQuery {
    Object.entries(filters).forEach(([key, value]) => {
      // `undefined` means "optional filter, skip". A bare `null` is an explicit
      // IS NULL filter (for example `deleted_at: null` to exclude soft-deleted rows).
      if (value === undefined) return;
      if (value === null) {
        query = query.is(key, null);
        return;
      }

      if (Array.isArray(value)) {
        query = query.in(key, value);
      } else if (typeof value === 'object') {
        Object.entries(value as Record<string, unknown>).forEach(([op, val]) => {
          switch (op) {
            case 'eq':
              query = query.eq(key, val);
              break;
            case 'neq':
              query = query.neq(key, val);
              break;
            case 'gt':
              query = query.gt(key, val);
              break;
            case 'gte':
              query = query.gte(key, val);
              break;
            case 'lt':
              query = query.lt(key, val);
              break;
            case 'lte':
              query = query.lte(key, val);
              break;
            case 'ilike':
              query = query.ilike(key, `%${String(val)}%`);
              break;
            case 'in':
              if (Array.isArray(val)) {
                query = query.in(key, val);
              }
              break;
            case 'is':
              query = query.is(key, val);
              break;
            default:
              break;
          }
        });
      } else {
        query = query.eq(key, value);
      }
    });
    return query;
  }

  /**
   * Validate data against a registered schema.
   */
  _validate(table: string, data: any, isUpdate: boolean = false) {
    const schema = this.schemas[table];
    if (!schema) return;

    Object.keys(schema).forEach((key) => {
      const rules = schema[key];
      const value = data[key];

      if (!isUpdate && rules.required && (value === undefined || value === null)) {
        throw new Error(`Validation Error: ${key} is required for ${table}`);
      }

      if (value !== undefined && value !== null) {
        if (rules.type === 'number' && typeof value !== 'number') {
          throw new Error(`Validation Error: ${key} must be a number`);
        }
        if (rules.min && value < rules.min) {
          throw new Error(`Validation Error: ${key} must be at least ${rules.min}`);
        }
      }
    });
  }

  /**
   * Log a security or non-DB event to the audit system.
   * @param {object} logData - { action, nonprofit_id, status, metadata, original_data, proposed_data }
   */
  async auditLog(logData: any) {
    try {
      // Audit logging requires an authenticated user: the audit-logger function
      // returns 401 without one (it then inserts via service_role). Skip silently
      // when logged out so anonymous/public flows do not spam the console with 401s.
      const {
        data: { session },
      } = await this.supabase.auth.getSession();
      if (!session) {
        return { success: false, skipped: true };
      }
      // Fire and forget
      this.invoke('audit-logger', logData).catch((err) => {
        console.warn('[API] Audit log delivery failed:', err.message);
      });
      return { success: true };
    } catch (error) {
      console.warn('[API] Audit log initiation failed:', error.message);
      return { success: false, error };
    }
  }

  /**
   * Direct access to supabase for edge cases (storage, auth, realtime).
   * Use sparingly — prefer the methods above.
   */
  get supabase() {
    return supabase;
  }

  /**
   * Centralized telemetry logging.
   */
  _log(action, table, metadata = {}) {
    if (!this.telemetryEnabled) return;
    console.log(`[API] ${new Date().toISOString()} | ${action} | ${table}`, metadata); // pre-commit-guard-allow

    // This deliberately does NOT write to audit_logs, and the note that used to
    // sit here was wrong about why. It read "Triggers handle the DB side, so we
    // don't need to double-log here", which is untrue for a large part of the
    // schema: only 10 tables carry fn_audit_log, and 4 more carry an
    // INSERT-ONLY trigger, so a program UPDATE went unaudited for as long as
    // that comment stood.
    //
    // The right place to close a gap is a database trigger, where a write
    // cannot route around it, not a client-side log that any other caller
    // bypasses. Coverage is tracked by `npm run attribution:coverage`.
  }

  /**
   * Centralized error handling.
   */
  _handleError(error: any, context: string) {
    console.error(`[API ERROR] ${context}:`, error.message || error);

    // Log critical security errors
    if (error.message?.includes('JWT') || error.message?.includes('permission denied')) {
      this.auditLog({
        action: 'security_violation_attempt',
        status: 'failure',
        metadata: { context, error: error.message },
      });
    }
  }
}
