import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  developerApi,
  parseApiAccess,
  parseApiKeys,
  parseApiRequests,
  parseApiUsage,
  parseRotatedKey,
} from './developerApi';

const invokePhilAction = vi.hoisted(() => vi.fn());
vi.mock('./intelligence/philInvoke', () => ({ invokePhilAction }));

const keyRow = {
  id: 'k1',
  key_prefix: 'mlk_phil_ab',
  name: 'Reporting',
  scopes: ['mcp:read'],
  created_at: '2026-11-01T00:00:00Z',
  revoked_at: null,
  last_used_at: '2026-11-20T10:00:00Z',
  created_by: 'u1',
  created_by_name: 'Ana',
};

const requestRow = {
  requestId: 'req-1',
  createdAt: '2026-11-24T10:00:00Z',
  method: 'GET',
  route: '/v1/programs',
  capability: 'programs.read',
  status: 200,
  latencyMs: 42.6,
  rowsReturned: 3,
  credentialKind: 'api_key',
  credentialId: 'k1',
  keyName: 'Reporting',
};

describe('developerApi parsing', () => {
  it('parses access and refuses unknown plan tiers', () => {
    expect(parseApiAccess({ switchEnabled: true, planTier: 'plus', planEligible: true })).toEqual({
      switchEnabled: true,
      planTier: 'plus',
      planEligible: true,
    });
    expect(
      parseApiAccess({ switchEnabled: true, planTier: 'gold', planEligible: true }),
    ).toBeNull();
    expect(
      parseApiAccess({ switchEnabled: 'yes', planTier: 'free', planEligible: false }),
    ).toBeNull();
    expect(parseApiAccess(null)).toBeNull();
  });

  it('maps key rows to camelCase and rejects a malformed row', () => {
    expect(parseApiKeys({ keys: [keyRow] })).toEqual([
      {
        id: 'k1',
        keyPrefix: 'mlk_phil_ab',
        name: 'Reporting',
        scopes: ['mcp:read'],
        createdAt: '2026-11-01T00:00:00Z',
        revokedAt: null,
        lastUsedAt: '2026-11-20T10:00:00Z',
        createdBy: 'u1',
        createdByName: 'Ana',
      },
    ]);
    expect(parseApiKeys({ keys: [{ ...keyRow, scopes: [1] }] })).toBeNull();
    expect(parseApiKeys({})).toBeNull();
  });

  it('requires every rotate field', () => {
    const rotated = {
      id: 'k2',
      apiKey: 'mlk_phil_new',
      keyPrefix: 'mlk_phil_cd',
      scopes: ['mcp:read'],
      replacedKeyId: 'k1',
      message: 'Old key revoked.',
    };
    expect(parseRotatedKey(rotated)).toEqual(rotated);
    expect(parseRotatedKey({ ...rotated, apiKey: '' })).toBeNull();
    expect(parseRotatedKey({ ...rotated, replacedKeyId: undefined })).toBeNull();
  });

  it('parses usage, floors counts, and defaults truncated to false', () => {
    const usage = parseApiUsage({
      days: [{ day: '2026-11-24', calls: 10.7, errors: 2 }],
      totals: { calls: 10, errors: 2, rateLimited: 1, medianLatencyMs: null },
      topRoutes: [{ route: '/v1/programs', calls: 8 }],
    });
    expect(usage).toEqual({
      days: [{ day: '2026-11-24', calls: 10, errors: 2 }],
      totals: { calls: 10, errors: 2, rateLimited: 1, medianLatencyMs: null },
      topRoutes: [{ route: '/v1/programs', calls: 8 }],
      truncated: false,
    });
    expect(
      parseApiUsage({
        days: [{ day: '24/11/2026', calls: 1, errors: 0 }],
        totals: { calls: 1, errors: 0, rateLimited: 0, medianLatencyMs: 5 },
        topRoutes: [],
      }),
    ).toBeNull();
    expect(
      parseApiUsage({
        days: [],
        totals: { calls: 1, errors: 0, rateLimited: 0, medianLatencyMs: 5 },
        topRoutes: [],
        truncated: true,
      })?.truncated,
    ).toBe(true);
  });

  it('parses request pages and normalizes unknown credential kinds to null', () => {
    const page = parseApiRequests({
      requests: [requestRow, { ...requestRow, requestId: 'req-2', credentialKind: 'cookie' }],
      nextBefore: '2026-11-24T09:00:00Z',
    });
    expect(page?.requests[0].latencyMs).toBe(42);
    expect(page?.requests[1].credentialKind).toBeNull();
    expect(page?.nextBefore).toBe('2026-11-24T09:00:00Z');
    expect(parseApiRequests({ requests: [{ ...requestRow, status: '200' }] })).toBeNull();
  });
});

describe('developerApi calls', () => {
  beforeEach(() => invokePhilAction.mockReset());

  it('sends nonprofitId and clamps days and limit', async () => {
    invokePhilAction.mockResolvedValue({ data: { requests: [], nextBefore: null }, error: null });
    await developerApi.listApiRequests({
      nonprofitId: 'org-1',
      keyId: 'k1',
      onlyErrors: true,
      before: '2026-11-24T09:00:00Z',
      limit: 500,
    });
    expect(invokePhilAction).toHaveBeenCalledWith('listApiRequests', {
      nonprofitId: 'org-1',
      keyId: 'k1',
      onlyErrors: true,
      before: '2026-11-24T09:00:00Z',
      limit: 100,
    });
    invokePhilAction.mockResolvedValue({ data: null, error: null });
    await developerApi.getApiUsage({ nonprofitId: 'org-1', days: 90 });
    expect(invokePhilAction).toHaveBeenLastCalledWith('getApiUsage', {
      nonprofitId: 'org-1',
      days: 30,
    });
  });

  it('passes create scopes in the payload phil-ops reads', async () => {
    invokePhilAction.mockResolvedValue({ data: { apiKey: 'mlk_phil_x' }, error: null });
    const result = await developerApi.createApiKey({
      nonprofitId: 'org-1',
      name: 'CI',
      scopes: ['mcp:read', 'mcp:stage'],
    });
    expect(invokePhilAction).toHaveBeenCalledWith('createPhilApiKey', {
      nonprofitId: 'org-1',
      name: 'CI',
      payload: { scopes: ['mcp:read', 'mcp:stage'] },
    });
    expect(result.data?.apiKey).toBe('mlk_phil_x');
  });

  it('turns transport errors, thrown errors and malformed data into Error values', async () => {
    invokePhilAction.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden' } });
    expect((await developerApi.getApiAccess('org-1')).error?.message).toBe('Forbidden');
    invokePhilAction.mockRejectedValueOnce(new Error('offline'));
    expect((await developerApi.getApiAccess('org-1')).error?.message).toBe('offline');
    invokePhilAction.mockResolvedValueOnce({ data: { switchEnabled: 1 }, error: null });
    const bad = await developerApi.getApiAccess('org-1');
    expect(bad.data).toBeNull();
    expect(bad.error).toBeInstanceOf(Error);
  });
});
