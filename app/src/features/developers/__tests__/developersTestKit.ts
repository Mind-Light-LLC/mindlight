import { vi } from 'vitest';

/** Shared fixtures and mocks for the Developers panel tests. */
export const mocks = {
  getApiAccess: vi.fn(),
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  rotateApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  getApiUsage: vi.fn(),
  listApiRequests: vi.fn(),
  confirm: vi.fn(),
  workspace: { userRole: 'admin', dashboardNonprofitId: 'org-1' } as {
    userRole: string;
    dashboardNonprofitId: string;
  },
};

export const keyFixture = {
  id: 'k1',
  keyPrefix: 'mlk_phil_ab',
  name: 'Reporting',
  scopes: ['mcp:read'],
  createdAt: '2026-11-01T00:00:00Z',
  revokedAt: null,
  lastUsedAt: null,
  createdBy: 'u1',
  createdByName: 'Ana Ruiz',
};

export function requestFixture(id: string, status = 200) {
  return {
    requestId: id,
    createdAt: '2026-11-24T10:00:00Z',
    method: 'GET',
    route: '/v1/programs',
    capability: null,
    status,
    latencyMs: 40,
    rowsReturned: 3,
    credentialKind: 'api_key' as const,
    credentialId: 'k1',
    keyName: 'Reporting',
  };
}

export function resetMocks() {
  mocks.workspace = { userRole: 'admin', dashboardNonprofitId: 'org-1' };
  mocks.getApiAccess.mockReset().mockResolvedValue({
    data: { switchEnabled: true, planTier: 'plus', planEligible: true },
    error: null,
  });
  mocks.listApiKeys.mockReset().mockResolvedValue({ data: [], error: null });
  mocks.createApiKey.mockReset();
  mocks.rotateApiKey.mockReset();
  mocks.revokeApiKey.mockReset().mockResolvedValue({ data: true, error: null });
  mocks.getApiUsage.mockReset();
  mocks.listApiRequests.mockReset().mockResolvedValue({
    data: { requests: [], nextBefore: null },
    error: null,
  });
  mocks.confirm.mockReset().mockResolvedValue(true);
}
