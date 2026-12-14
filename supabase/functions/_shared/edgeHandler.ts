/**
 * Shared Edge request handler primitives: CORS preflight, optional boot/request
 * secret preflight (`assertEdgeSecretsPresent` / `assertRequiredSecretsPresent`),
 * typed HTTP status errors (`EdgeHttpError`), JSON response formatting, and
 * scrubbed `captureEdgeError` reporting exclusively for `status >= 500` faults.
 *
 * Strict TypeScript. Zero `any`, zero em dashes.
 */

import {
  assertEdgeSecretsPresent,
  assertRequiredSecretsPresent,
  EdgePreflightError,
  type EnvLookup,
  type PreflightOptions,
} from './edgePreflight.ts';
import { MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE } from './philAccess.ts';
import { getCorsHeaders } from './security.ts';
import { captureEdgeError, type EdgeErrorContext, type EdgeHandler } from './sentryEdge.ts';

export class EdgeHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'EdgeHttpError';
    this.status = status;
    this.code = code ?? defaultCodeForStatus(status);
  }
}

export type EdgeErrorCapture = (error: unknown, context: EdgeErrorContext) => Promise<void>;

export type EdgeCorsSource =
  Record<string, string> | ((origin: string | null) => Record<string, string>);

export interface ReportServerErrorOptions {
  readonly status?: number;
  readonly code?: string;
  readonly correlationId?: string;
  readonly captureError?: EdgeErrorCapture;
}

export interface EdgeRequestContext {
  readonly req: Request;
  readonly corsHeaders: Record<string, string>;
  readonly correlationId: string;
  readonly json: (
    payload: unknown,
    status?: number,
    extraHeaders?: Record<string, string>,
  ) => Response;
  readonly reportServerError: (error: unknown, status?: number, code?: string) => Promise<boolean>;
}

export interface EdgeHandlerOptions<TResult = unknown> {
  readonly name: string;
  readonly requiredSecrets?: readonly string[];
  readonly preflightSecrets?: boolean | PreflightOptions;
  readonly preflightStatus?: 500 | 503;
  readonly corsHeaders?: EdgeCorsSource;
  readonly env?: EnvLookup;
  readonly optionsBody?: BodyInit | null;
  readonly captureError?: EdgeErrorCapture;
  readonly handler: (ctx: EdgeRequestContext) => Promise<TResult | Response> | TResult | Response;
}

export type DefineEdgeHandlerConfig<TResult = unknown> = EdgeHandlerOptions<TResult>;

const SAFE_CORRELATION_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
// prettier-ignore
const STATUS_CODE_MAP: Readonly<Record<number, string>> = {
  400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED', 409: 'CONFLICT', 429: 'RATE_LIMITED', 503: 'SERVICE_UNAVAILABLE',
};

function defaultCodeForStatus(status: number): string {
  return STATUS_CODE_MAP[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
}

function resolveCorrelationId(req?: Request, explicit?: string): string {
  if (explicit && SAFE_CORRELATION_ID_RE.test(explicit.trim())) return explicit.trim();
  const fromHeader = req?.headers.get('x-correlation-id')?.trim() ?? '';
  return SAFE_CORRELATION_ID_RE.test(fromHeader) ? fromHeader : crypto.randomUUID();
}

function resolveCorsHeaders(req: Request, source?: EdgeCorsSource): Record<string, string> {
  const origin = req.headers.get('origin');
  if (typeof source === 'function') return source(origin);
  if (source) return { ...source };
  return getCorsHeaders(origin);
}

function readNumericStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const rec = error as Record<string, unknown>;
  const candidate = typeof rec.status === 'number' ? rec.status : rec.httpStatus;
  return typeof candidate === 'number' && Number.isFinite(candidate) ? Math.trunc(candidate) : null;
}

function readErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as Record<string, unknown>).code;
  return typeof code === 'string' && code.trim().length > 0 ? code.trim() : undefined;
}

function classifyEdgeError(
  error: unknown,
  preflightStatus: 500 | 503 = 500,
): { status: number; code: string; message: string } {
  if (error instanceof EdgePreflightError) {
    return {
      status: preflightStatus,
      code: 'EDGE_PREFLIGHT_FAILED',
      message: 'Service configuration preflight failed',
    };
  }
  const explicitStatus = readNumericStatus(error);
  if (explicitStatus !== null) {
    const raw = error instanceof Error ? error.message.trim() : '';
    const message = raw || (explicitStatus >= 500 ? 'Internal server error' : 'Request failed');
    return {
      status: explicitStatus,
      code: readErrorCode(error) ?? defaultCodeForStatus(explicitStatus),
      message,
    };
  }
  if (error instanceof Error && error.message.includes(MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE)) {
    return {
      status: 503,
      code: 'MEMBERSHIP_CHECK_UNAVAILABLE',
      message: MEMBERSHIP_CHECK_UNAVAILABLE_MESSAGE,
    };
  }
  return {
    status: 500,
    code: readErrorCode(error) ?? 'INTERNAL_ERROR',
    message: 'Internal server error',
  };
}

export function jsonEdgeResponse(
  payload: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {},
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders },
  });
}

export async function reportIfServerError(
  fnName: string,
  error: unknown,
  req?: Request,
  statusOrOpts?: number | ReportServerErrorOptions,
): Promise<boolean> {
  const opts: ReportServerErrorOptions =
    typeof statusOrOpts === 'number' ? { status: statusOrOpts } : (statusOrOpts ?? {});
  const classified = classifyEdgeError(error);
  const status = typeof opts.status === 'number' ? opts.status : classified.status;
  if (status < 500) return false;

  const context: EdgeErrorContext = {
    fn: fnName,
    httpStatus: status,
    code: opts.code ?? classified.code,
    correlation_id: resolveCorrelationId(req, opts.correlationId),
    ...(req ? { request_url: req.url, http_method: req.method } : {}),
  };
  try {
    await (opts.captureError ?? captureEdgeError)(error, context);
  } catch {
    // Telemetry failures must never break the request path.
  }
  return true;
}

export function defineEdgeHandler<TResult = unknown>(
  config: EdgeHandlerOptions<TResult>,
): EdgeHandler {
  return async (req: Request): Promise<Response> => {
    const corsHeaders = resolveCorsHeaders(req, config.corsHeaders);
    if (req.method === 'OPTIONS') {
      return new Response(config.optionsBody === undefined ? 'ok' : config.optionsBody, {
        status: 200,
        headers: corsHeaders,
      });
    }

    const correlationId = resolveCorrelationId(req);
    let reportedInTurn = false;
    const preflightStatus: 500 | 503 =
      config.preflightStatus ??
      (config.requiredSecrets && config.requiredSecrets.length > 0 && !config.preflightSecrets
        ? 503
        : 500);

    const reportServerError = async (
      error: unknown,
      status?: number,
      code?: string,
    ): Promise<boolean> => {
      const reported = await reportIfServerError(config.name, error, req, {
        status,
        code,
        correlationId,
        captureError: config.captureError,
      });
      if (reported) reportedInTurn = true;
      return reported;
    };

    try {
      if (config.preflightSecrets) {
        const preflightOpts: PreflightOptions =
          typeof config.preflightSecrets === 'object' ? config.preflightSecrets : {};
        assertEdgeSecretsPresent(config.env, preflightOpts);
      }
      if (config.requiredSecrets && config.requiredSecrets.length > 0) {
        assertRequiredSecretsPresent(config.requiredSecrets, config.env);
      }

      const result = await config.handler({
        req,
        corsHeaders,
        correlationId,
        json: (payload, status = 200, extra) =>
          jsonEdgeResponse(payload, status, corsHeaders, extra),
        reportServerError,
      });

      if (result instanceof Response) {
        if (result.status >= 500 && !reportedInTurn) {
          await reportServerError(
            new EdgeHttpError(`${config.name} returned HTTP ${result.status}`, result.status),
            result.status,
          );
        }
        const headers = new Headers(corsHeaders);
        result.headers.forEach((value, key) => headers.set(key, value));
        return new Response(result.body, {
          status: result.status,
          statusText: result.statusText,
          headers,
        });
      }
      return jsonEdgeResponse(result, 200, corsHeaders);
    } catch (error) {
      const { status, code, message } = classifyEdgeError(error, preflightStatus);
      if (!reportedInTurn) {
        await reportServerError(error, status, code);
      }
      const body =
        status >= 500
          ? { ok: false, error: message, code, correlation_id: correlationId }
          : { ok: false, error: message, code };
      return jsonEdgeResponse(body, status, corsHeaders);
    }
  };
}

export function defineEdgeFunction<TResult = unknown>(
  options: EdgeHandlerOptions<TResult>,
): EdgeHandler {
  return defineEdgeHandler(options);
}
