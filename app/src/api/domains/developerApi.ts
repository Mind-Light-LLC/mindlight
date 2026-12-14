/**
 * Developer portal data access: org API keys for the public REST API
 * (https://api.mindlight.studio), plus access state, usage and the request log.
 *
 * Every call routes to phil-ops (the same function that hosts the existing key
 * actions) with `nonprofitId` in the body. Responses are parsed defensively: a
 * response that does not match the contract resolves to an error, never to a
 * partially typed value.
 */
import { invokePhilAction } from './intelligence/philInvoke';

export type ApiPlanTier = 'free' | 'plus' | 'pro' | 'verified';

export type DeveloperApiAccess = {
  switchEnabled: boolean;
  planTier: ApiPlanTier;
  planEligible: boolean;
};

export type DeveloperApiKey = {
  id: string;
  keyPrefix: string;
  name: string | null;
  scopes: string[];
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdBy: string | null;
  createdByName: string | null;
};

export type DeveloperApiKeySecret = {
  id: string | null;
  apiKey: string;
  keyPrefix: string | null;
  scopes: string[];
};

export type RotatedDeveloperApiKey = {
  id: string;
  apiKey: string;
  keyPrefix: string;
  scopes: string[];
  replacedKeyId: string;
  message: string;
};

export type ApiUsageDay = { day: string; calls: number; errors: number };

export type DeveloperApiUsage = {
  days: ApiUsageDay[];
  totals: { calls: number; errors: number; rateLimited: number; medianLatencyMs: number | null };
  topRoutes: { route: string; calls: number }[];
  /** True when the window hit the server's read cap, so totals are lower bounds. */
  truncated: boolean;
};

export type ApiCredentialKind = 'api_key' | 'oauth';

export type ApiRequestLogEntry = {
  requestId: string;
  createdAt: string;
  method: string;
  route: string | null;
  capability: string | null;
  status: number;
  latencyMs: number;
  rowsReturned: number | null;
  credentialKind: ApiCredentialKind | null;
  credentialId: string | null;
  keyName: string | null;
};

export type ApiRequestLogPage = { requests: ApiRequestLogEntry[]; nextBefore: string | null };

export type ListApiRequestsInput = {
  nonprofitId: string;
  keyId?: string;
  onlyErrors?: boolean;
  before?: string;
  limit?: number;
};

export type DeveloperApiResult<T> = { data: T | null; error: Error | null };

const INCOMPLETE = 'The response was incomplete. Please retry.';
const PLAN_TIERS: readonly ApiPlanTier[] = ['free', 'plus', 'pro', 'verified'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const optStr = (v: unknown): string | null => (isStr(v) ? v : null);
const optNum = (v: unknown): number | null => (isNum(v) ? v : null);
const isStrList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);
const count = (v: number) => Math.max(0, Math.floor(v));

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (isObj(error) && isStr(error.message) && error.message) return new Error(error.message);
  return new Error(INCOMPLETE);
}

async function settle<T>(
  request: Promise<{ data: unknown; error: unknown }>,
  parse: (value: unknown) => T | null,
): Promise<DeveloperApiResult<T>> {
  try {
    const { data, error } = await request;
    if (error) return { data: null, error: toError(error) };
    const value = parse(data);
    return value === null
      ? { data: null, error: new Error(INCOMPLETE) }
      : { data: value, error: null };
  } catch (cause) {
    return { data: null, error: toError(cause) };
  }
}

export function parseApiAccess(v: unknown): DeveloperApiAccess | null {
  if (!isObj(v) || !isBool(v.switchEnabled) || !isBool(v.planEligible)) return null;
  const tier = PLAN_TIERS.find((t) => t === v.planTier);
  return tier
    ? { switchEnabled: v.switchEnabled, planTier: tier, planEligible: v.planEligible }
    : null;
}

function parseKey(v: unknown): DeveloperApiKey | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.key_prefix) || !isStr(v.created_at)) return null;
  if (!isStrList(v.scopes)) return null;
  if (!(v.name === null || v.name === undefined || isStr(v.name))) return null;
  return {
    id: v.id,
    keyPrefix: v.key_prefix,
    name: optStr(v.name),
    scopes: v.scopes,
    createdAt: v.created_at,
    revokedAt: optStr(v.revoked_at),
    lastUsedAt: optStr(v.last_used_at),
    createdBy: optStr(v.created_by),
    createdByName: optStr(v.created_by_name),
  };
}

export function parseApiKeys(v: unknown): DeveloperApiKey[] | null {
  if (!isObj(v) || !Array.isArray(v.keys)) return null;
  const keys = v.keys.map(parseKey);
  return keys.every((key): key is DeveloperApiKey => key !== null) ? keys : null;
}

function parseCreated(v: unknown): DeveloperApiKeySecret | null {
  if (!isObj(v) || !isStr(v.apiKey) || v.apiKey.length === 0) return null;
  return {
    id: optStr(v.id),
    apiKey: v.apiKey,
    keyPrefix: optStr(v.keyPrefix),
    scopes: isStrList(v.scopes) ? v.scopes : [],
  };
}

export function parseRotatedKey(v: unknown): RotatedDeveloperApiKey | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.apiKey) || v.apiKey.length === 0) return null;
  if (!isStr(v.keyPrefix) || !isStrList(v.scopes) || !isStr(v.replacedKeyId)) return null;
  return {
    id: v.id,
    apiKey: v.apiKey,
    keyPrefix: v.keyPrefix,
    scopes: v.scopes,
    replacedKeyId: v.replacedKeyId,
    message: optStr(v.message) ?? '',
  };
}

function parseDay(v: unknown): ApiUsageDay | null {
  if (!isObj(v) || !isStr(v.day) || !/^\d{4}-\d{2}-\d{2}$/.test(v.day)) return null;
  if (!isNum(v.calls) || !isNum(v.errors)) return null;
  return { day: v.day, calls: count(v.calls), errors: count(v.errors) };
}

export function parseApiUsage(v: unknown): DeveloperApiUsage | null {
  if (!isObj(v) || !Array.isArray(v.days) || !Array.isArray(v.topRoutes) || !isObj(v.totals)) {
    return null;
  }
  const days = v.days.map(parseDay);
  if (!days.every((d): d is ApiUsageDay => d !== null)) return null;
  const t = v.totals;
  if (!isNum(t.calls) || !isNum(t.errors) || !isNum(t.rateLimited)) return null;
  const topRoutes: { route: string; calls: number }[] = [];
  for (const row of v.topRoutes) {
    if (!isObj(row) || !isStr(row.route) || !isNum(row.calls)) return null;
    topRoutes.push({ route: row.route, calls: count(row.calls) });
  }
  return {
    days,
    totals: {
      calls: count(t.calls),
      errors: count(t.errors),
      rateLimited: count(t.rateLimited),
      medianLatencyMs: optNum(t.medianLatencyMs),
    },
    topRoutes,
    truncated: v.truncated === true,
  };
}

function parseRequest(v: unknown): ApiRequestLogEntry | null {
  if (!isObj(v) || !isStr(v.requestId) || !isStr(v.createdAt) || !isStr(v.method)) return null;
  if (!isNum(v.status) || !isNum(v.latencyMs)) return null;
  const kind =
    v.credentialKind === 'api_key' || v.credentialKind === 'oauth' ? v.credentialKind : null;
  return {
    requestId: v.requestId,
    createdAt: v.createdAt,
    method: v.method,
    route: optStr(v.route),
    capability: optStr(v.capability),
    status: v.status,
    latencyMs: count(v.latencyMs),
    rowsReturned: optNum(v.rowsReturned),
    credentialKind: kind,
    credentialId: optStr(v.credentialId),
    keyName: optStr(v.keyName),
  };
}

export function parseApiRequests(v: unknown): ApiRequestLogPage | null {
  if (!isObj(v) || !Array.isArray(v.requests)) return null;
  const requests = v.requests.map(parseRequest);
  if (!requests.every((r): r is ApiRequestLogEntry => r !== null)) return null;
  return { requests, nextBefore: optStr(v.nextBefore) };
}

const clampDays = (days: number | undefined) => Math.min(30, Math.max(1, Math.floor(days ?? 14)));

export const developerApi = {
  getApiAccess: (nonprofitId: string) =>
    settle(invokePhilAction('getApiAccess', { nonprofitId }), parseApiAccess),
  listApiKeys: (nonprofitId: string) =>
    settle(invokePhilAction('listPhilApiKeys', { nonprofitId }), parseApiKeys),
  createApiKey: (p: { nonprofitId: string; name: string; scopes: string[] }) =>
    settle(
      invokePhilAction('createPhilApiKey', {
        nonprofitId: p.nonprofitId,
        name: p.name,
        payload: { scopes: p.scopes },
      }),
      parseCreated,
    ),
  rotateApiKey: (p: { nonprofitId: string; keyId: string }) =>
    settle(
      invokePhilAction('rotatePhilApiKey', { nonprofitId: p.nonprofitId, keyId: p.keyId }),
      parseRotatedKey,
    ),
  revokeApiKey: (p: { nonprofitId: string; keyId: string }) =>
    settle(
      invokePhilAction('revokePhilApiKey', { nonprofitId: p.nonprofitId, keyId: p.keyId }),
      (v) => (isObj(v) || v === null ? true : null),
    ),
  getApiUsage: (p: { nonprofitId: string; days?: number }) =>
    settle(
      invokePhilAction('getApiUsage', { nonprofitId: p.nonprofitId, days: clampDays(p.days) }),
      parseApiUsage,
    ),
  listApiRequests: (p: ListApiRequestsInput) => {
    const body: Record<string, unknown> = { nonprofitId: p.nonprofitId };
    if (p.keyId) body.keyId = p.keyId;
    if (p.onlyErrors) body.onlyErrors = true;
    if (p.before) body.before = p.before;
    if (p.limit !== undefined) body.limit = Math.min(100, Math.max(1, Math.floor(p.limit)));
    return settle(invokePhilAction('listApiRequests', body), parseApiRequests);
  },
};
