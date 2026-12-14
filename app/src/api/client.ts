import { supabase } from '@lib/supabaseClient';
import { copyEdgeInvokeDetails, setEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { correlationHeaders, newCorrelationId, recordFailedCall } from '@lib/monitoringFailedCalls';
import * as coreClient from './client/ApiClient';
import {
  extractEdgeFunctionErrorMessage,
  getSessionToken,
  isInvokeTransportError,
  looksLikeRawLeak,
  patchInvokeErrorMetadata,
} from './client/invokeHelpers';

export * from './apiClientTypes';
export { ApiClient, api } from './client/ApiClient';
export { default } from './client/ApiClient';

/** HTTP header propagating the active multi-hat stakeholder principal to Edge Functions. */
export const PRINCIPAL_ID_HEADER = 'x-ml-principal-id' as const;

export interface PrincipalContextSnapshot {
  readonly principalId: string | null;
  readonly principalKind: string | null;
}

export interface EdgeInvokeOptions {
  accessToken?: string | null;
  timeoutMs?: number;
}

declare module './client/ApiClient' {
  interface ApiClient {
    setPrincipalContext(principalId: string | null, principalKind?: string | null): void;
    getPrincipalContext(): PrincipalContextSnapshot;
  }
}

interface PrincipalState {
  principalId: string | null;
  principalKind: string | null;
}

const principalStateByClient = new WeakMap<object, PrincipalState>();
let pendingPrincipalState: PrincipalState = { principalId: null, principalKind: null };
let prototypePatched = false;

function getStateFor(instance: object): PrincipalState {
  let state = principalStateByClient.get(instance);
  if (!state) {
    state = { ...pendingPrincipalState };
    principalStateByClient.set(instance, state);
  }
  return state;
}

function normalizePrincipalState(
  principalId: string | null,
  principalKind?: string | null,
): PrincipalState {
  const trimmedId = typeof principalId === 'string' ? principalId.trim() : '';
  if (!trimmedId) {
    return { principalId: null, principalKind: null };
  }
  const trimmedKind = typeof principalKind === 'string' ? principalKind.trim() : '';
  return { principalId: trimmedId, principalKind: trimmedKind || null };
}

function readStringField(record: unknown, key: string): string | undefined {
  if (!record || typeof record !== 'object') return undefined;
  const val = (record as Record<string, unknown>)[key];
  return typeof val === 'string' && val.length > 0 ? val : undefined;
}

function readErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const ctx = (error as { context?: { status?: unknown } }).context;
  return typeof ctx?.status === 'number' ? ctx.status : undefined;
}

function readErrorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const msg = (error as { message?: unknown }).message;
  return typeof msg === 'string' ? msg : undefined;
}

function readErrorName(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' ? name : undefined;
}

function ensurePrincipalPrototypePatched(): boolean {
  if (prototypePatched) return true;
  let ClientCtor: typeof coreClient.ApiClient | undefined;
  try {
    ClientCtor = coreClient.ApiClient;
  } catch {
    // Circular import entry via `./client/ApiClient` before class declaration completes.
    return false;
  }
  if (!ClientCtor?.prototype) return false;

  const baseInvoke = ClientCtor.prototype.invoke;

  ClientCtor.prototype.setPrincipalContext = function setPrincipalContextMethod(
    this: coreClient.ApiClient,
    principalId: string | null,
    principalKind?: string | null,
  ): void {
    const next = normalizePrincipalState(principalId, principalKind);
    pendingPrincipalState = next;
    principalStateByClient.set(this, next);
  };

  ClientCtor.prototype.getPrincipalContext = function getPrincipalContextMethod(
    this: coreClient.ApiClient,
  ): PrincipalContextSnapshot {
    const current = getStateFor(this);
    return {
      principalId: current.principalId,
      principalKind: current.principalKind,
    };
  };

  ClientCtor.prototype.invoke = async function invokeWithPrincipalContext(
    this: coreClient.ApiClient,
    functionName: string,
    payload: unknown = {},
    options: EdgeInvokeOptions = {},
  ) {
    const activePrincipalId = getStateFor(this).principalId;
    if (!activePrincipalId) {
      return baseInvoke.call(this, functionName, payload, options);
    }

    const timeoutMs = options.timeoutMs;
    if (typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0) {
      let timer: ReturnType<typeof setTimeout> | undefined;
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
      ]).finally(() => {
        if (timer !== undefined) clearTimeout(timer);
      });
    }

    const correlationId = newCorrelationId();
    const principalHeaders: Record<string, string> = {
      [PRINCIPAL_ID_HEADER]: activePrincipalId,
    };

    const normalizeGenericEdgeMessage = (raw: string | undefined): string => {
      const fallback = `The ${functionName} service returned an error. Please retry, or contact support@mindlight.studio if the problem persists.`;
      if (!raw || looksLikeRawLeak(raw)) return fallback;
      return raw;
    };

    const invokeViaDirectFetch = async (authorizationToken?: string | null) => {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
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
          ...principalHeaders,
        },
        body: JSON.stringify(payload),
      });

      let responseBody: unknown = null;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }

      if (!response.ok) {
        const msg =
          readStringField(responseBody, 'error') ||
          readStringField(responseBody, 'message') ||
          `Edge Function ${functionName} failed.`;
        const err = new Error(msg);
        const echoedId = readStringField(responseBody, 'correlation_id') ?? correlationId;
        setEdgeInvokeDetails(err, {
          functionName,
          status: response.status,
          path: `/functions/v1/${functionName}`,
          responseCode:
            readStringField(responseBody, 'code') ?? readStringField(responseBody, 'error_code'),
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

    try {
      const overrideToken = options.accessToken?.trim() || null;
      const sessionToken = overrideToken || (await getSessionToken());
      const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

      const { data, error } = await supabase.functions.invoke(functionName, {
        body: payload as Record<string, unknown>,
        headers: {
          Authorization: `Bearer ${sessionToken || anonKey}`,
          ...correlationHeaders(correlationId),
          ...principalHeaders,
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

      const hasHttpResponseStatus = typeof readErrorStatus(error) === 'number';
      const errMsg = readErrorMessage(error) || '';
      if (
        !hasHttpResponseStatus &&
        (isInvokeTransportError(error) ||
          /non[- ]?2xx/i.test(errMsg) ||
          readErrorName(error) === 'FunctionsHttpError')
      ) {
        try {
          return await invokeViaDirectFetch(sessionToken);
        } catch (fallbackError: unknown) {
          const friendly = new Error(
            normalizeGenericEdgeMessage(readErrorMessage(fallbackError) || errMsg),
          );
          copyEdgeInvokeDetails(fallbackError, friendly);
          patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
          this._handleError(friendly, `INVOKE ${functionName} (fallback)`);
          return { data: null, error: friendly };
        }
      }

      const friendly = new Error(normalizeGenericEdgeMessage(errMsg));
      patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
      this._handleError(friendly, `INVOKE ${functionName}`);
      return { data: null, error: friendly };
    } catch (error: unknown) {
      const friendly = new Error(normalizeGenericEdgeMessage(readErrorMessage(error)));
      copyEdgeInvokeDetails(error, friendly);
      patchInvokeErrorMetadata(friendly, error, functionName, correlationId);
      this._handleError(friendly, `INVOKE ${functionName}`);
      return { data: null, error: friendly };
    }
  };

  prototypePatched = true;
  return true;
}

if (!ensurePrincipalPrototypePatched()) {
  queueMicrotask(() => {
    ensurePrincipalPrototypePatched();
  });
}

export function setPrincipalContext(
  principalId: string | null,
  principalKind?: string | null,
): void {
  if (ensurePrincipalPrototypePatched()) {
    coreClient.api.setPrincipalContext(principalId, principalKind);
    return;
  }
  pendingPrincipalState = normalizePrincipalState(principalId, principalKind);
}

export function getPrincipalContext(): PrincipalContextSnapshot {
  if (ensurePrincipalPrototypePatched()) {
    return coreClient.api.getPrincipalContext();
  }
  return {
    principalId: pendingPrincipalState.principalId,
    principalKind: pendingPrincipalState.principalKind,
  };
}
