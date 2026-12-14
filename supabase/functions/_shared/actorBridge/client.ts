/**
 * Edge HTTP client for `projects/phil-actors` (`POST /v1/actors/send` and
 * `POST /v1/actors/signal`) with AWS BAA host allowlisting, dark-deploy fallback
 * (`PHIL_ACTORS_RUNTIME_ENABLED`), and explicit fail-closed mode.
 * No `any`, no em dashes.
 */

import {
  computeActorPayloadSha256,
  isActorRuntimeEnabled,
  isLocalDevEnvironment,
  readEnvSafe,
  validateActorBaseUrl,
} from './policy.ts';
import {
  type ActorAddress,
  type ActorBridgeCallOptions,
  type ActorBridgeClient,
  type ActorBridgeClientConfig,
  ActorBridgeError,
  type ActorBridgeErrorCode,
  type ActorBridgeOutcome,
  type ActorMessage,
  type ActorSignal,
  formatActorId,
  parseActorId,
  PHIL_ACTORS_BASE_URL_ENV,
  PHIL_ACTORS_INGRESS_TOKEN_ENV,
} from './types.ts';

export {
  computeActorPayloadSha256,
  isActorRuntimeEnabled,
  isLocalDevEnvironment,
  readEnvSafe,
  validateActorBaseUrl,
};

export const DEFAULT_ACTOR_BRIDGE_TIMEOUT_MS = 10_000;

function mapHttpFailure(status: number, body: Record<string, unknown>): ActorBridgeError {
  const remoteMsg =
    typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : typeof body.error === 'string' && body.error.trim()
        ? body.error.trim()
        : `actor runtime HTTP ${status}`;
  const table: Record<number, { code: ActorBridgeErrorCode; retryable: boolean }> = {
    400: { code: 'invalid_payload', retryable: false },
    401: { code: 'unauthorized', retryable: false },
    403: { code: 'forbidden', retryable: false },
    404: { code: 'not_found', retryable: false },
    409: { code: 'conflict', retryable: false },
    413: { code: 'payload_too_large', retryable: false },
    503: { code: 'draining', retryable: true },
  };
  const mapped = table[status] ?? {
    code: 'remote_error' as const,
    retryable: status === 429 || status >= 500,
  };
  return new ActorBridgeError(mapped.code, remoteMsg, {
    statusCode: status,
    retryable: mapped.retryable,
  });
}

function resolveAddress(target: ActorAddress | string): { actorId: string; address: ActorAddress } {
  const address = typeof target === 'string' ? parseActorId(target) : target;
  const actorId = formatActorId(address);
  return {
    actorId,
    address: {
      ...address,
      nonprofitId: address.nonprofitId.trim(),
      key: address.key.trim(),
    },
  };
}

function toOutcomeOrThrow<TResult>(
  err: ActorBridgeError,
  failClosed: boolean,
): ActorBridgeOutcome<TResult> {
  if (failClosed) throw err;
  return {
    ok: false,
    status: 'error',
    code: err.code,
    ...(err.statusCode !== undefined ? { statusCode: err.statusCode } : {}),
    message: err.message,
    retryable: err.retryable,
  };
}

export function createActorBridgeClient(config: ActorBridgeClientConfig = {}): ActorBridgeClient {
  const readEnv = config.readEnv ?? readEnvSafe;
  const fetchFn = config.fetchImpl ?? fetch;
  const defaultTimeoutMs = config.timeoutMs ?? DEFAULT_ACTOR_BRIDGE_TIMEOUT_MS;
  const isEnabled = (): boolean => config.enabled ?? isActorRuntimeEnabled(readEnv);

  const postActorEndpoint = async <TResult>(
    route: '/v1/actors/send' | '/v1/actors/signal',
    target: ActorAddress | string,
    envelope: { message: ActorMessage<string, unknown> } | { signal: ActorSignal<string, unknown> },
    options: ActorBridgeCallOptions = {},
  ): Promise<ActorBridgeOutcome<TResult>> => {
    const failClosed = options.failClosed === true;
    if (!isEnabled()) {
      if (failClosed) {
        throw new ActorBridgeError(
          'runtime_disabled',
          'PHIL_ACTORS_RUNTIME_ENABLED is off; refusing fail-closed actor call',
        );
      }
      return { ok: false, status: 'disabled', reason: 'runtime_disabled' };
    }

    let resolvedTarget: { actorId: string; address: ActorAddress };
    let baseUrl: string;
    let token: string;
    try {
      resolvedTarget = resolveAddress(target);
      const rawUrl = config.baseUrl ?? readEnv(PHIL_ACTORS_BASE_URL_ENV) ?? '';
      const allowLocalDev = config.allowLocalDev ?? isLocalDevEnvironment(readEnv);
      baseUrl = validateActorBaseUrl(rawUrl, { allowLocalDev });
      token = (config.ingressToken ?? readEnv(PHIL_ACTORS_INGRESS_TOKEN_ENV) ?? '').trim();
      if (!token) {
        throw new ActorBridgeError('missing_config', 'PHIL_ACTORS_INGRESS_TOKEN is missing');
      }
      if ('message' in envelope && !envelope.message.type?.trim()) {
        throw new ActorBridgeError('invalid_payload', 'message.type must be a non-empty string');
      }
      if ('signal' in envelope && !envelope.signal.signal?.trim()) {
        throw new ActorBridgeError('invalid_payload', 'signal.signal must be a non-empty string');
      }
    } catch (caught: unknown) {
      const bridgeErr =
        caught instanceof ActorBridgeError
          ? caught
          : new ActorBridgeError(
              'invalid_payload',
              caught instanceof Error ? caught.message : 'invalid actor call',
            );
      return toOutcomeOrThrow(bridgeErr, failClosed);
    }

    const controller = new AbortController();
    const timeoutMs = Math.max(100, options.timeoutMs ?? defaultTimeoutMs);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onCallerAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      const res = await fetchFn(`${baseUrl}${route}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=utf-8',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          actorId: resolvedTarget.actorId,
          address: resolvedTarget.address,
          ...envelope,
        }),
        signal: controller.signal,
      });

      const rawText = await res.text();
      let parsed: Record<string, unknown> = {};
      if (rawText.trim()) {
        try {
          const json: unknown = JSON.parse(rawText);
          if (typeof json === 'object' && json !== null && !Array.isArray(json)) {
            parsed = json as Record<string, unknown>;
          }
        } catch {
          parsed = {};
        }
      }

      if (!res.ok || parsed.ok !== true) {
        return toOutcomeOrThrow(mapHttpFailure(res.status, parsed), failClosed);
      }
      const actorId = typeof parsed.actorId === 'string' ? parsed.actorId : resolvedTarget.actorId;
      return {
        ok: true,
        status: 'delivered',
        actorId,
        result: (parsed.result ?? {}) as TResult,
      };
    } catch (caught: unknown) {
      if (caught instanceof ActorBridgeError) {
        return toOutcomeOrThrow(caught, failClosed);
      }
      const code: ActorBridgeErrorCode = timedOut ? 'timeout' : 'network_error';
      const message = timedOut
        ? `actor request timed out after ${timeoutMs}ms`
        : caught instanceof Error
          ? caught.message
          : 'actor network error';
      return toOutcomeOrThrow(new ActorBridgeError(code, message, { retryable: true }), failClosed);
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  };

  return {
    isEnabled,
    send: <TResult = Record<string, unknown>>(
      target: ActorAddress | string,
      message: ActorMessage<string, unknown>,
      options?: ActorBridgeCallOptions,
    ) => postActorEndpoint<TResult>('/v1/actors/send', target, { message }, options),
    signal: <TResult = Record<string, unknown>>(
      target: ActorAddress | string,
      signal: ActorSignal<string, unknown>,
      options?: ActorBridgeCallOptions,
    ) => postActorEndpoint<TResult>('/v1/actors/signal', target, { signal }, options),
    async sendOrThrow<TResult = Record<string, unknown>>(
      target: ActorAddress | string,
      message: ActorMessage<string, unknown>,
      options?: Omit<ActorBridgeCallOptions, 'failClosed'>,
    ): Promise<{ actorId: string; result: TResult }> {
      const out = await postActorEndpoint<TResult>(
        '/v1/actors/send',
        target,
        { message },
        { ...options, failClosed: true },
      );
      if (!out.ok) throw new ActorBridgeError('remote_error', 'unexpected non-ok actor response');
      return { actorId: out.actorId, result: out.result };
    },
    async signalOrThrow<TResult = Record<string, unknown>>(
      target: ActorAddress | string,
      signal: ActorSignal<string, unknown>,
      options?: Omit<ActorBridgeCallOptions, 'failClosed'>,
    ): Promise<{ actorId: string; result: TResult }> {
      const out = await postActorEndpoint<TResult>(
        '/v1/actors/signal',
        target,
        { signal },
        { ...options, failClosed: true },
      );
      if (!out.ok) throw new ActorBridgeError('remote_error', 'unexpected non-ok actor response');
      return { actorId: out.actorId, result: out.result };
    },
  };
}
